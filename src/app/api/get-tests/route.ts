
import { google } from 'googleapis';
import { NextRequest, NextResponse } from 'next/server';
import { CustomTest } from '@/lib/definitions';
import { initialTests } from '@/lib/constants';

const SHEET_NAME = 'Tests';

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

async function readSheetData(sheets: any, spreadsheetId: string, range: string): Promise<any[][]> {
    try {
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: spreadsheetId,
            range: range,
        });
        return response.data.values || [];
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
     return NextResponse.json(initialTests, { status: 200, headers: { 'X-Fallback': 'true' } });
  }
  
  const SPREADSHEET_ID = config.sheetId;

  try {
    const sheets = await getGoogleSheetsClient();
    
    const testsData = await readSheetData(sheets, SPREADSHEET_ID, `${SHEET_NAME}!A2:G`);
    
    const customTests: CustomTest[] = testsData.map(row => ({
      id: row[0],
      name: row[1],
      instructions: row[2] || '',
      fields: row[3] ? JSON.parse(row[3]) : [],
      scoreCalculation: row[4] ? JSON.parse(row[4]) : { method: 'none' },
      cutoffScore: row[5] ? Number(row[5]) : null,
      created: row[6],
      isPredefined: false, // All tests from sheets are custom
    }));

    // Combine predefined and custom tests, giving priority to custom tests if IDs conflict.
    const combinedTests = [...initialTests];
    const predefinedIds = new Set(initialTests.map(t => t.id));
    for (const customTest of customTests) {
      if (predefinedIds.has(customTest.id)) {
        // Overwrite predefined with custom if same ID.
        const index = combinedTests.findIndex(t => t.id === customTest.id);
        if (index !== -1) {
          combinedTests[index] = customTest;
        }
      } else {
        combinedTests.push(customTest);
      }
    }


    return NextResponse.json(combinedTests, { status: 200 });

  } catch (error: any) {
    console.error('Error al leer tests de Google Sheets:', error);
    // Return initial tests as a fallback on error
    return NextResponse.json(initialTests, { 
        status: 500, 
        headers: { 'X-Error-Message': `Error al leer tests de Google Sheets: ${error.message}` }
    });
  }
}
