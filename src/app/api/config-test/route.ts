
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { format } from 'date-fns';

const SHEET_NAME = 'Resultados';

// Function to get config from environment variables
function getGoogleSheetsConfig() {
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const sheetId = process.env.GOOGLE_SHEET_ID;

  if (!privateKey || !clientEmail || !sheetId) {
    throw new Error('Las credenciales de Google Sheets no están configuradas en las variables de entorno del servidor.');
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
  const { test } = await req.json();

  let config;
  try {
    config = getGoogleSheetsConfig();
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }

  const SPREADSHEET_ID = config.sheetId;

  try {
    switch (test) {
      case 'auth':
        await getGoogleSheetsClient();
        return NextResponse.json({ success: true, message: 'Autenticación con Google exitosa.' });

      case 'read':
        const sheetsRead = await getGoogleSheetsClient();
        const response = await sheetsRead.spreadsheets.values.get({
          spreadsheetId: SPREADSHEET_ID,
          range: `${SHEET_NAME}!A1`,
        });
        const value = response.data.values ? response.data.values[0][0] : 'vacía';
        return NextResponse.json({ success: true, message: `Lectura de celda A1 exitosa. Valor: "${value}"` });

      case 'write':
        const sheetsWrite = await getGoogleSheetsClient();
        const timestamp = format(new Date(), 'yyyy-MM-dd HH:mm:ss');
        await sheetsWrite.spreadsheets.values.update({
            spreadsheetId: SPREADSHEET_ID,
            range: `${SHEET_NAME}!A1`,
            valueInputOption: 'USER_ENTERED',
            requestBody: {
                values: [[`Última prueba de escritura: ${timestamp}`]],
            },
        });
        return NextResponse.json({ success: true, message: `Escritura en celda A1 exitosa. Valor escrito: "${timestamp}"` });

      default:
        return NextResponse.json({ success: false, message: 'Test no válido.' }, { status: 400 });
    }
  } catch (error: any) {
    console.error(`Error en el test '${test}':`, error);
    
    let errorMessage = `Error en el test '${test}': ${error.message}`;
    if (error.response?.data?.error?.message) {
      errorMessage = `Error de API de Google en el test '${test}': ${error.response.data.error.message}`;
    }
    
    return NextResponse.json({ success: false, message: errorMessage }, { status: 500 });
  }
}
