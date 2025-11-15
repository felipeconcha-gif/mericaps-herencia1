
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { Supervisor, Therapist } from '@/lib/definitions';

const SUPERVISORS_SHEET_NAME = 'Supervisores';
const THERAPISTS_SHEET_NAME = 'Terapeutas';

function getGoogleSheetsConfig() {
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const sheetId = process.env.GOOGLE_SHEET_ID;

  if (!privateKey || !clientEmail || !sheetId) {
    throw new Error('Google Sheets credentials are not set in environment variables.');
  }

  return { privateKey, clientEmail, sheetId };
}

async function getGoogleSheetsClient() {
  const { privateKey, clientEmail } = getGoogleSheetsConfig();
  const credentials = {
    client_email: clientEmail,
    private_key: privateKey.replace(/\\n/g, '\n'),
  };

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  const client = await auth.getClient();
  const sheets = google.sheets({ version: 'v4', auth: client });
  return sheets;
}

async function ensureHeader(sheets: any, spreadsheetId: string, sheetName: string, header: string[]) {
    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: spreadsheetId,
            range: `${sheetName}!A1:${String.fromCharCode(64 + header.length)}1`,
        });
        if (!response.data.values || response.data.values.length === 0) {
            await sheets.spreadsheets.values.update({
                spreadsheetId: spreadsheetId, range: `${sheetName}!A1`,
                valueInputOption: 'RAW', requestBody: { values: [header] },
            });
        }
    } catch (err: any) {
        if (err.code === 400 && err.errors[0]?.message.includes('Unable to parse range')) {
            await sheets.spreadsheets.values.update({
                spreadsheetId: spreadsheetId, range: `${sheetName}!A1`,
                valueInputOption: 'RAW', requestBody: { values: [header] },
            });
        } else { throw err; }
    }
}


export async function POST(req: NextRequest) {
  const { professional, role, isNew } = await req.json();
  let SPREADSHEET_ID;

  try {
    const config = getGoogleSheetsConfig();
    SPREADSHEET_ID = config.sheetId;
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  try {
    const sheets = await getGoogleSheetsClient();

    let sheetName: string;
    let header: string[];
    let rowData: (string | null)[];

    if (role === 'supervisor') {
      sheetName = SUPERVISORS_SHEET_NAME;
      header = ['id', 'code', 'name', 'email', 'department', 'expiry', 'created', 'assignedTherapists'];
      const sup = professional as Supervisor;
      rowData = [sup.id, sup.code, sup.name, sup.email, sup.department, sup.expiry, sup.created, sup.assignedTherapists.join(',')];
    } else {
      sheetName = THERAPISTS_SHEET_NAME;
      header = ['id', 'code', 'name', 'email', 'department', 'expiry', 'created'];
      const ther = professional as Therapist;
      rowData = [ther.id, ther.code, ther.name, ther.email, ther.department, ther.expiry, ther.created];
    }
    
    await ensureHeader(sheets, SPREADSHEET_ID, sheetName, header);

    if (isNew) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: sheetName,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });
      return NextResponse.json({ message: `${role === 'supervisor' ? 'Supervisor' : 'Terapeuta'} creado exitosamente.` }, { status: 200 });
    } else {
      // Update existing
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `${sheetName}!A:A`, // Search for ID in the first column
      });
      const rows = response.data.values;
      const rowIndex = rows ? rows.findIndex(row => row[0] === professional.id) : -1;

      if (rowIndex === -1) {
        // Not found, so append as a new one
         await sheets.spreadsheets.values.append({
            spreadsheetId: SPREADSHEET_ID,
            range: sheetName,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: [rowData] },
        });
        return NextResponse.json({ message: 'No se encontró el profesional, se ha creado uno nuevo.' }, { status: 200 });
      }

      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `${sheetName}!A${rowIndex + 1}:${String.fromCharCode(64 + header.length)}${rowIndex + 1}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });

      return NextResponse.json({ message: `${role === 'supervisor' ? 'Supervisor' : 'Terapeuta'} actualizado exitosamente.` }, { status: 200 });
    }

  } catch (error: any) {
    console.error('Error al guardar profesional en Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor.', error: error.message }, { status: 500 });
  }
}
