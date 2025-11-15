
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { ClinicalInfo } from '@/lib/definitions';

const SHEET_NAME = 'InformacionClinica';

function getGoogleSheetsConfig() {
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const sheetId = process.env.GOOGLE_SHEET_ID;

  if (!privateKey || !clientEmail || !sheetId) {
    // This is a server-side error, not a client error
    return null;
  }

  return { privateKey, clientEmail, sheetId };
}

async function getGoogleSheetsClient() {
  const config = getGoogleSheetsConfig();
  if (!config) {
    throw new Error('Google Sheets credentials are not set in environment variables.');
  }
  const { privateKey, clientEmail } = config;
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

async function readSheetData(sheets: any, spreadsheetId: string, range: string): Promise<any[][] | undefined> {
    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: spreadsheetId,
            range: range,
        });
        return response.data.values;
    } catch (error: any) {
        if (error.code === 400 && error.errors[0]?.message.includes('Unable to parse range')) {
            return [];
        }
        throw error;
    }
}

export async function GET(req: NextRequest) {
  const config = getGoogleSheetsConfig();

  if (!config) {
    // Return an empty object or a specific message if not configured
    return NextResponse.json({}, { status: 200, headers: { 'X-Warning': 'Google Sheets not configured on server.' } });
  }
  const SPREADSHEET_ID = config.sheetId;

  try {
    const sheets = await getGoogleSheetsClient();
    
    const clinicalData = await readSheetData(sheets, SPREADSHEET_ID, `${SHEET_NAME}!A2:F`);
    
    const clinicalInfo: Record<string, ClinicalInfo> = {};
    if (clinicalData) {
        for (const row of clinicalData) {
            const patientName = row[0];
            if (patientName) {
                clinicalInfo[patientName] = {
                    id: patientName,
                    workObjectives: row[1] || '',
                    diagnosis: row[2] || '',
                    notes: row[3] || '',
                    processStatus: row[4] as 'en-proceso' | 'proceso-cerrado' || 'en-proceso',
                    lastUpdated: row[5] || '',
                };
            }
        }
    }

    return NextResponse.json(clinicalInfo, { status: 200 });

  } catch (error: any) {
    console.error('Error al leer datos clínicos de Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor al obtener datos clínicos.', error: error.message }, { status: 500 });
  }
}
