
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';

// Configuration
const SHEET_NAME = 'Resultados'; // The name of the sheet (tab) in your spreadsheet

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

async function ensureHeaderRow(sheets: any, spreadsheetId: string) {
    const header = [
        'ID', 'Nombre Paciente', 'Fecha Test', 'Fecha Sesión', 'Tipo Test', 'Nombre Test', 
        'Estado Sesión', 'Motivo No Realizado', 'Otro Motivo', 'Puntaje Final', 'Notas', 
        'Fuente', 'Código Paciente', 'ID Terapeuta Asignado', 'Puntuaciones'
    ];

    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: spreadsheetId,
            range: `${SHEET_NAME}!A1:O1`,
        });

        if (!response.data.values || response.data.values.length === 0) {
            // Header is missing, write it.
            await sheets.spreadsheets.values.update({
                spreadsheetId: spreadsheetId,
                range: `${SHEET_NAME}!A1`,
                valueInputOption: 'RAW',
                requestBody: {
                    values: [header],
                },
            });
        }
    } catch (err: any) {
        // A 400 error with "Unable to parse range" means the sheet doesn't exist.
        if (err.code === 400 && err.errors[0]?.message.includes('Unable to parse range')) {
             // Sheet doesn't exist, so we create it by adding the header.
             // Google Sheets API automatically creates the sheet when you write to a non-existent one.
            await sheets.spreadsheets.values.update({
                spreadsheetId: spreadsheetId,
                range: `${SHEET_NAME}!A1`,
                valueInputOption: 'RAW',
                requestBody: {
                    values: [header],
                },
            });
        } else {
            // For any other error, we re-throw it to be caught by the main handler.
            throw err;
        }
    }
}

export async function POST(req: NextRequest) {
  const result = await req.json();
  let SPREADSHEET_ID;

  try {
    const config = getGoogleSheetsConfig();
    SPREADSHEET_ID = config.sheetId;
  } catch (error: any) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
  
  try {
    const sheets = await getGoogleSheetsClient();
    await ensureHeaderRow(sheets, SPREADSHEET_ID);
    
    const row = [
        result.id,
        result.patient_name,
        result.test_date,
        result.session_date,
        result.test_type,
        result.test_type_name,
        result.session_status,
        result.not_completed_reason,
        result.other_reason_text,
        result.finalScore,
        result.notes,
        result.source,
        result.patient_code,
        result.assigned_therapist,
        JSON.stringify(result.scores),
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SPREADSHEET_ID,
      range: `${SHEET_NAME}!A:O`,
      valueInputOption: 'USER_ENTERED',
      requestBody: {
        values: [row],
      },
    });

    return NextResponse.json({ message: 'Resultado guardado en Google Sheets' }, { status: 200 });

  } catch (error: any) {
    console.error('Error al escribir en Google Sheets:', error);
    let errorMessage = 'Error interno del servidor al guardar el resultado.';
    // Provide more specific feedback from the Google API if available
    if (error.response?.data?.error?.message) {
      errorMessage = `Error de API de Google: ${error.response.data.error.message}`;
    }
    return NextResponse.json({ message: errorMessage, error: error.message }, { status: 500 });
  }
}
