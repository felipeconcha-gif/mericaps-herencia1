
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { ClinicalInfo } from '@/lib/definitions';

const SHEET_NAME = 'InformacionClinica';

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
  const { info } = await req.json();
  let SPREADSHEET_ID;

  try {
    const config = getGoogleSheetsConfig();
    SPREADSHEET_ID = config.sheetId;
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  try {
    const sheets = await getGoogleSheetsClient();

    const header = ['patientName', 'workObjectives', 'diagnosis', 'notes', 'processStatus', 'lastUpdated'];
    await ensureHeader(sheets, SPREADSHEET_ID, SHEET_NAME, header);

    const rowData = [
        info.id, // patientName is the ID
        info.workObjectives,
        info.diagnosis,
        info.notes,
        info.processStatus,
        info.lastUpdated,
    ];

    const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!A:A`,
    });
    const rows = response.data.values;
    const rowIndex = rows ? rows.findIndex(row => row[0] === info.id) : -1;

    if (rowIndex === -1) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: SHEET_NAME,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });
      return NextResponse.json({ message: 'Información clínica creada exitosamente.' }, { status: 200 });
    } else {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!A${rowIndex + 1}:${String.fromCharCode(64 + header.length)}${rowIndex + 1}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });
      return NextResponse.json({ message: 'Información clínica actualizada exitosamente.' }, { status: 200 });
    }

  } catch (error: any) {
    console.error('Error al guardar información clínica en Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor.', error: error.message }, { status: 500 });
  }
}
