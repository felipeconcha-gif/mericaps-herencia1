
'use client';

import { 
    doc, 
    setDoc, 
    deleteDoc, 
    collection, 
    writeBatch,
    Timestamp
} from 'firebase/firestore';
import { firestore } from '@/firebase/client';
import type { CustomTest, PatientCode, Supervisor, Therapist, ClinicalInfo, TestResult, ScheduledReminder } from './definitions';

// Generic save function
async function saveData<T extends { id: string }>(collectionName: string, data: T, isNew: boolean): Promise<void> {
    const docRef = doc(firestore, collectionName, data.id);
    await setDoc(docRef, data, { merge: !isNew });
}

// --- Test Management ---
export async function saveTest(test: CustomTest, isNew: boolean): Promise<void> {
    return saveData('psychologicalTests', test, isNew);
}

export async function deleteTest(testId: string): Promise<void> {
    const docRef = doc(firestore, 'psychologicalTests', testId);
    await deleteDoc(docRef);
}


// --- Professional (Roles) Management ---
export async function saveProfessional(professional: Supervisor | Therapist, role: 'supervisor' | 'therapist', isNew: boolean): Promise<void> {
    const collectionName = role === 'supervisor' ? 'supervisors' : 'therapists';
    return saveData(collectionName, professional, isNew);
}

export async function deleteProfessional(id: string, role: 'supervisor' | 'therapist'): Promise<void> {
    const collectionName = role === 'supervisor' ? 'supervisors' : 'therapists';
    const docRef = doc(firestore, collectionName, id);
    await deleteDoc(docRef);
}


// --- Patient Code Management ---
export async function savePatientCode(patientCode: PatientCode): Promise<void> {
    return saveData('patientAccessCodes', patientCode, true);
}

export async function updatePatientCode(patientCode: PatientCode): Promise<void> {
    return saveData('patientAccessCodes', patientCode, false);
}

export async function deletePatientCode(codeId: string): Promise<void> {
    const docRef = doc(firestore, 'patientAccessCodes', codeId);
    await deleteDoc(docRef);
}

// --- Clinical Info Management ---
export async function saveClinicalInfo(info: ClinicalInfo): Promise<void> {
    return saveData('clinicalInfo', info, false); // Always merge/update
}

// --- Test Result Management ---
export async function saveTestResult(result: TestResult): Promise<void> {
    return saveData('testResults', result, true);
}

export async function deleteTestResult(resultId: string): Promise<void> {
    const docRef = doc(firestore, 'testResults', resultId);
    await deleteDoc(docRef);
}

// --- Scheduled Reminder Management ---
export async function saveScheduledReminder(reminder: ScheduledReminder): Promise<void> {
    return saveData('scheduledReminders', reminder, true);
}

export async function updateScheduledReminder(reminder: ScheduledReminder): Promise<void> {
    return saveData('scheduledReminders', reminder, false);
}
