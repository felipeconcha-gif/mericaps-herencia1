
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { Supervisor, Therapist, User } from '@/lib/definitions';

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


export async function POST(req: NextRequest) {
  const { code } = await req.json();

  if (!code) {
    return NextResponse.json({ success: false, message: 'Código no proporcionado.' }, { status: 400 });
  }
  
  const upperCaseCode = code.trim().toUpperCase();
  
  const config = getGoogleSheetsConfig();
  if (!config) {
    return NextResponse.json({ success: false, message: 'La configuración del servidor no está completa.' }, { status: 500 });
  }

  const SPREADSHEET_ID = config.sheetId;

  try {
    const sheets = await getGoogleSheetsClient();
    
    // Check Supervisors
    const supervisorsData = await readSheetData(sheets, SPREADSHEET_ID, `${SUPERVISORS_SHEET_NAME}!A2:H`);
    if (supervisorsData) {
      const supervisorRow = supervisorsData.find(row => row[1] === upperCaseCode);
      if (supervisorRow) {
        const supervisor: Supervisor = {
          id: supervisorRow[0], code: supervisorRow[1], name: supervisorRow[2],
          email: supervisorRow[3] || null, department: supervisorRow[4] || null,
          expiry: supervisorRow[5] || null, created: supervisorRow[6],
          assignedTherapists: supervisorRow[7] ? supervisorRow[7].split(',') : [],
        };
        if (supervisor.expiry && new Date() > new Date(supervisor.expiry)) {
          return NextResponse.json({ success: false, message: 'Código de supervisor ha expirado.' });
        }
        const user: User = { id: supervisor.id, role: 'supervisor', name: supervisor.name, data: supervisor };
        return NextResponse.json({ success: true, user });
      }
    }

    // Check Therapists
    const therapistsData = await readSheetData(sheets, SPREADSHEET_ID, `${THERAPISTS_SHEET_NAME}!A2:G`);
    if (therapistsData) {
        const therapistRow = therapistsData.find(row => row[1] === upperCaseCode);
        if (therapistRow) {
            const therapist: Therapist = {
                id: therapistRow[0], code: therapistRow[1], name: therapistRow[2],
                email: therapistRow[3] || null, department: therapistRow[4] || null,
                expiry: therapistRow[5] || null, created: therapistRow[6],
            };
            if (therapist.expiry && new Date() > new Date(therapist.expiry)) {
                return NextResponse.json({ success: false, message: 'Código de terapeuta ha expirado.' });
            }
            const user: User = { id: therapist.id, role: 'therapist', name: therapist.name, data: therapist };
            return NextResponse.json({ success: true, user });
        }
    }

    return NextResponse.json({ success: false, message: 'Código de acceso no válido.' }, { status: 404 });

  } catch (error: any) {
    console.error('Error al verificar código en Google Sheets:', error);
    return NextResponse.json({ success: false, message: 'Error interno del servidor.', error: error.message }, { status: 500 });
  }
}
