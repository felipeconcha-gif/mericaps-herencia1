
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';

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

export async function POST(req: NextRequest) {
  const { id } = await req.json();
  let SPREADSHEET_ID;

  try {
    const config = getGoogleSheetsConfig();
    SPREADSHEET_ID = config.sheetId;
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }

  try {
    const sheets = await getGoogleSheetsClient();

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A:A`,
    });

    const rows = response.data.values;
    if (!rows) {
        return NextResponse.json({ message: 'Test no encontrado.' }, { status: 404 });
    }
    
    const rowIndex = rows.findIndex(row => row[0] === id);

    if (rowIndex === -1) {
      return NextResponse.json({ message: 'Test no encontrado.' }, { status: 404 });
    }

    const sheetIdResponse = await sheets.spreadsheets.get({
        spreadsheetId: SPREADSHEET_ID
    });
    const sheet = sheetIdResponse.data.sheets?.find(s => s.properties?.title === SHEET_NAME);

    if (!sheet?.properties?.sheetId) {
        return NextResponse.json({ message: 'No se pudo encontrar el ID de la hoja.' }, { status: 500 });
    }

    await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: {
            requests: [{
                deleteDimension: {
                    range: {
                        sheetId: sheet.properties.sheetId,
                        dimension: 'ROWS',
                        startIndex: rowIndex, // rowIndex is 0-based, and so is the API's startIndex
                        endIndex: rowIndex + 1,
                    },
                },
            }],
        },
    });

    return NextResponse.json({ message: 'Test eliminado exitosamente.' }, { status: 200 });

  } catch (error: any) {
    console.error('Error al eliminar test de Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor.', error: error.message }, { status: 500 });
  }
}
