
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { CustomTest } from '@/lib/definitions';

const SHEET_NAME = 'Tests';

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
  const { test, isNew } = await req.json();
  let SPREADSHEET_ID;

  try {
    const config = getGoogleSheetsConfig();
    SPREADSHEET_ID = config.sheetId;
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }


  try {
    const sheets = await getGoogleSheetsClient();
    
    const header = ['id', 'name', 'instructions', 'fields', 'scoreCalculation', 'cutoffScore', 'created'];
    await ensureHeader(sheets, SPREADSHEET_ID, SHEET_NAME, header);

    const testData = test as CustomTest;
    const rowData = [
        testData.id,
        testData.name,
        testData.instructions || '',
        JSON.stringify(testData.fields),
        JSON.stringify(testData.scoreCalculation),
        testData.cutoffScore ?? null,
        testData.created
    ];

    if (isNew) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: SHEET_NAME,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });
      return NextResponse.json({ message: 'Test creado exitosamente.' }, { status: 200 });
    } else {
      // Update existing
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!A:A`,
      });
      const rows = response.data.values;
      const rowIndex = rows ? rows.findIndex(row => row[0] === testData.id) : -1;

      if (rowIndex === -1) {
        // This case handles saving a predefined test as a custom test for the first time.
        // It's effectively a "create" operation from the Sheet's perspective.
        await sheets.spreadsheets.values.append({
            spreadsheetId: SPREADSHEET_ID,
            range: SHEET_NAME,
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: [rowData] },
        });
        return NextResponse.json({ message: 'Copia de test predefinido guardada como nuevo test personalizado.' }, { status: 200 });
      }

      // Update the existing row for a custom test
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `${SHEET_NAME}!A${rowIndex + 1}:${String.fromCharCode(64 + header.length)}${rowIndex + 1}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values: [rowData] },
      });

      return NextResponse.json({ message: 'Test actualizado exitosamente.' }, { status: 200 });
    }

  } catch (error: any) {
    console.error('Error al guardar test en Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor.', error: error.message }, { status: 500 });
  }
}
