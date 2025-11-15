
"use client";

import { useMemo, useState } from 'react';
import type { User, TestResult, CustomTest, PatientCode, Supervisor, Therapist } from '@/lib/definitions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertCircle, TrendingUp, TrendingDown, ChevronsRight, Maximize, Minimize } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Button } from '../ui/button';
import { cn } from '@/lib/utils';


interface ClinicalDashboardProps {
  user: User;
  testResults: TestResult[];
  customTests: CustomTest[];
  patientCodes: PatientCode[];
  therapists: Therapist[];
  supervisors: Supervisor[];
}

export function ClinicalDashboard({ user, testResults = [], customTests = [], patientCodes = [], therapists = [], supervisors = [] }: ClinicalDashboardProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const visiblePatientNames = useMemo(() => {
    let patientNames = new Set<string>();

    if (user.role === 'therapist') {
      // Find patients directly assigned to this therapist via test results or patient codes
      testResults.forEach(r => { if (r.assigned_therapist === user.id) patientNames.add(r.patient_name) });
      patientCodes.forEach(pc => { if (pc.assignedTherapist === user.id) patientNames.add(pc.patientName) });
    }
    
    if (user.role === 'supervisor') {
      const supervisor = user.data as Supervisor;
      const assignedTherapistIds = new Set(supervisor.assignedTherapists);
      // Find patients of the assigned therapists
      testResults.forEach(r => { if (r.assigned_therapist && assignedTherapistIds.has(r.assigned_therapist)) patientNames.add(r.patient_name) });
      patientCodes.forEach(pc => { if (pc.assignedTherapist && assignedTherapistIds.has(pc.assignedTherapist)) patientNames.add(pc.patientName) });
    }

    return Array.from(patientNames).sort();
  }, [user, testResults, patientCodes]);

  const dashboardData = useMemo(() => {
    return visiblePatientNames.map(patientName => {
      const patientResults = testResults
        .filter(r => r.patient_name === patientName)
        .sort((a, b) => new Date(b.session_date).getTime() - new Date(a.session_date).getTime());

      // 1. Alert in last response
      let lastResponseAlert = 'no';
      if (patientResults.length > 0) {
        const lastResult = patientResults[0];
        const testConfig = customTests.find(t => t.id === lastResult.test_type);
        if (testConfig && lastResult.session_status === 'completed') {
          for (const field of testConfig.fields) {
            if (field.alertEnabled && typeof field.alertThreshold === 'number') {
              const scoreValue = Number(lastResult.scores[field.id]);
              if (!isNaN(scoreValue) && scoreValue >= field.alertThreshold) {
                lastResponseAlert = 'yes';
                break;
              }
            }
          }
        }
      }

      // 2. Attendances and Absences
      const attendances = patientResults.filter(r => r.session_status === 'completed').length;
      const absences = patientResults.filter(r => r.session_status === 'not-completed').length;
      const totalSessions = attendances + absences;
      const attendanceRate = totalSessions > 0 ? (attendances / totalSessions) * 100 : 0;

      // 3. Score changes (therapeutic and alliance)
      const getScoreChange = (testIdPrefix: string) => {
        const relevantResults = patientResults
            .filter(r => r.test_type.startsWith(testIdPrefix) && r.finalScore !== undefined && r.session_status === 'completed');

        if (relevantResults.length < 2) return null; // Not enough data
        
        const lastScore = relevantResults[0].finalScore!;
        const penultimateScore = relevantResults[1].finalScore!;
        return penultimateScore - lastScore; // Positive means improvement
      };

      const therapeuticChange = getScoreChange('phq') ?? getScoreChange('gad');
      const allianceChange = getScoreChange('srs');

      return {
        patientName,
        lastResponseAlert,
        attendances,
        absences,
        attendanceRate,
        therapeuticChange,
        allianceChange
      };
    });
  }, [visiblePatientNames, testResults, customTests]);

  if (dashboardData.length === 0) {
    return null; // Don't show the dashboard if there's no data for the user
  }

  const renderChange = (change: number | null) => {
    if (change === null || change === 0) return <span className="text-muted-foreground">-</span>;
    const isImprovement = change > 0;
    return (
      <span className={`flex items-center gap-1 font-medium ${isImprovement ? 'text-green-600' : 'text-red-600'}`}>
        {isImprovement ? <TrendingUp size={16}/> : <TrendingDown size={16}/>}
        {change.toFixed(2)}
      </span>
    );
  };
  
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle>Panel Clínico Rápido</CardTitle>
          <CardDescription>Resumen de métricas clave de tus pacientes para guiar la atención.</CardDescription>
        </div>
        {dashboardData.length > 3 && (
            <Button variant="outline" size="sm" onClick={() => setIsExpanded(!isExpanded)}>
              {isExpanded ? <Minimize className="mr-2 h-4 w-4" /> : <Maximize className="mr-2 h-4 w-4" />}
              {isExpanded ? 'Ver menos' : 'Ver más'}
            </Button>
        )}
      </CardHeader>
      <CardContent className={cn("overflow-y-auto transition-all duration-300", isExpanded ? "max-h-[600px]" : "max-h-[260px]")}>
        <TooltipProvider>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Paciente</TableHead>
              <TableHead className="text-center">Alerta Última Resp.</TableHead>
              <TableHead className="text-center">Asist.</TableHead>
              <TableHead className="text-center">Ausen.</TableHead>
              <TableHead className="text-center">Tasa Asistencia</TableHead>
              <TableHead className="text-center">Δ Res. Terapéutico</TableHead>
              <TableHead className="text-center">Δ Alianza</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {dashboardData.map((data) => (
              <TableRow key={data.patientName}>
                <TableCell className="font-medium">{data.patientName}</TableCell>
                <TableCell className="text-center">
                  {data.lastResponseAlert === 'yes' ? 
                    <Badge variant="destructive" className="flex items-center gap-1 w-fit mx-auto"><AlertCircle size={14}/> SÍ</Badge>
                     : 
                    <Badge variant="secondary">No</Badge>
                  }
                </TableCell>
                <TableCell className="text-center">{data.attendances}</TableCell>
                <TableCell className="text-center">{data.absences}</TableCell>
                <TableCell className="text-center">{data.attendanceRate.toFixed(0)}%</TableCell>
                <TableCell className="text-center">
                  <Tooltip>
                    <TooltipTrigger asChild><div className="flex justify-center">{renderChange(data.therapeuticChange)}</div></TooltipTrigger>
                    <TooltipContent><p>Diferencia entre penúltima y última sesión (PHQ-9/GAD-7)</p></TooltipContent>
                  </Tooltip>
                </TableCell>
                <TableCell className="text-center">
                  <Tooltip>
                    <TooltipTrigger asChild><div className="flex justify-center">{renderChange(data.allianceChange)}</div></TooltipTrigger>
                    <TooltipContent><p>Diferencia entre penúltima y última sesión (SRS)</p></TooltipContent>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </TooltipProvider>
      </CardContent>
    </Card>
  );
}

