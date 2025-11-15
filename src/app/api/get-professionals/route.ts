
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
    return NextResponse.json({ supervisors: [], therapists: [] }, { status: 200, headers: { 'X-Warning': 'Google Sheets not configured on server.' } });
  }
  const SPREADSHEET_ID = config.sheetId;

  try {
    const sheets = await getGoogleSheetsClient();
    
    // Fetch Supervisors
    const supervisorsData = await readSheetData(sheets, SPREADSHEET_ID, `${SUPERVISORS_SHEET_NAME}!A2:H`);
    const supervisors: Supervisor[] = supervisorsData ? supervisorsData.map(row => ({
      id: row[0],
      code: row[1],
      name: row[2],
      email: row[3] || null,
      department: row[4] || null,
      expiry: row[5] || null,
      created: row[6],
      assignedTherapists: row[7] ? row[7].split(',').map((s: string) => s.trim()) : [],
    })) : [];

    // Fetch Therapists
    const therapistsData = await readSheetData(sheets, SPREADSHEET_ID, `${THERAPISTS_SHEET_NAME}!A2:G`);
    const therapists: Therapist[] = therapistsData ? therapistsData.map(row => ({
      id: row[0],
      code: row[1],
      name: row[2],
      email: row[3] || null,
      department: row[4] || null,
      expiry: row[5] || null,
      created: row[6],
    })) : [];

    return NextResponse.json({ supervisors, therapists }, { status: 200 });

  } catch (error: any) {
    console.error('Error al leer datos de Google Sheets:', error);
    return NextResponse.json({ message: 'Error interno del servidor al obtener los datos.', error: error.message }, { status: 500 });
  }
}
