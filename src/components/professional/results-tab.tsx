
"use client";

import { useState, useMemo } from 'react';
import type { User, CustomTest, PatientCode, Supervisor, TestResult, ClinicalInfo, Therapist } from '@/lib/definitions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend, ReferenceLine } from 'recharts';
import { ClinicalAnalysis } from './clinical-analysis';
import { Download, Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { useToast } from '@/hooks/use-toast';
import { deleteTestResult } from '@/lib/firestore-actions';


interface ResultsTabProps {
  user: User;
  customTests: CustomTest[];
  patientCodes: PatientCode[];
  supervisors: Supervisor[];
  therapists: Therapist[];
  testResults: TestResult[];
  clinicalInfo: Record<string, ClinicalInfo>;
}

function convertToCSV(data: any[], testConfigs: CustomTest[]) {
    if (data.length === 0) return '';

    const allVariableFields = testConfigs.flatMap(t => t.fields);
    
    // Create a map for quick lookup
    const variableMap = new Map(allVariableFields.map(f => [f.id, f.label]));
    variableMap.set('finalScore', 'Puntaje Final');


    const headers = [
        'patient_name', 
        'test_date',
        'session_date',
        'test_type_name',
        ...Array.from(variableMap.keys()).map(id => variableMap.get(id) || id)
    ];

    const csvRows = [headers.join(',')];

    for (const row of data) {
        const testTypeName = testConfigs.find(t => t.id === row.test_type)?.name || row.test_type;
        const values = [
            `"${row.patient_name}"`,
            `"${row.test_date}"`,
            `"${row.session_date}"`,
            `"${testTypeName}"`,
        ];

        const scores = { ...row.scores, finalScore: row.finalScore };

        for (const headerId of Array.from(variableMap.keys())) {
            const value = scores[headerId];
            if (value !== undefined) {
                 if (Array.isArray(value)) {
                    values.push(`"${value.join('; ')}"`);
                } else {
                    values.push(`"${String(value)}"`);
                }
            } else {
                values.push('');
            }
        }
        csvRows.push(values.join(','));
    }

    return csvRows.join('\n');
}


export function ResultsTab({ user, customTests = [], patientCodes, supervisors, therapists = [], testResults = [], clinicalInfo }: ResultsTabProps) {
  const [patientFilter, setPatientFilter] = useState<string>('all');
  const [testTypeFilter, setTestTypeFilter] = useState<Record<string, boolean>>({});
  const [selectedVariables, setSelectedVariables] = useState<Record<string, boolean>>({});
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);

  const selectedTestTypes = useMemo(() => Object.keys(testTypeFilter).filter(key => testTypeFilter[key]), [testTypeFilter]);

  const visibleTherapistIds = useMemo(() => {
    if (user.role === 'admin') {
        return (therapists || []).map(t => t.id);
    }
    if (user.role === 'supervisor') {
        const supervisor = user.data as Supervisor;
        // A supervisor can see their own assigned therapists
        return supervisor.assignedTherapists;
    }
    if (user.role === 'therapist') {
        // A therapist can only see themselves
        return [user.id];
    }
    return [];
}, [user, therapists]);


  const visiblePatientNames = useMemo(() => {
    // Start with all unique patient names from all sources
    const allPatientNames = [...new Set([
        ...testResults.map(r => r.patient_name),
        ...patientCodes.map(pc => pc.patientName)
    ])];

    if (user.role === 'admin') {
        return allPatientNames;
    }

    if (user.role === 'supervisor' || user.role === 'therapist') {
        // Filter patients who are explicitly assigned to a visible therapist via patientCodes
        const patientsOfVisibleTherapists = patientCodes
            .filter(pc => pc.assigned_therapist && visibleTherapistIds.includes(pc.assigned_therapist))
            .map(pc => pc.patientName);
        
        // Filter patients from test results who might not have a patientCode but have a result under a visible therapist
        const patientsFromResults = testResults
            .filter(r => r.assigned_therapist && visibleTherapistIds.includes(r.assigned_therapist))
            .map(r => r.patient_name);

        return [...new Set([...patientsOfVisibleTherapists, ...patientsFromResults])];
    }

    return [];
}, [patientCodes, testResults, visibleTherapistIds, user.role]);


  const filteredResults = useMemo(() => {
    let results = testResults.filter(r => visiblePatientNames.includes(r.patient_name));
    
    if (patientFilter && patientFilter !== 'all') {
      results = results.filter(r => r.patient_name === patientFilter);
    }
    if (selectedTestTypes.length > 0) {
      results = results.filter(r => selectedTestTypes.includes(r.test_type));
    }

    return results.filter(r => r.session_status === 'completed');
  }, [testResults, patientFilter, selectedTestTypes, visiblePatientNames]);

  const patientOptions = useMemo(() => {
    return [...new Set(visiblePatientNames)].sort();
  }, [visiblePatientNames]);

  const testTypeOptions = useMemo(() => {
    const usedTestTypes = [...new Set(testResults.map(r => r.test_type))];
    return usedTestTypes.map(type => {
      const test = (customTests || []).find(t => t.id === type);
      return {
        value: type,
        label: test?.name || type,
      }
    })
  }, [testResults, customTests]);

  const availableVariables = useMemo(() => {
    if (selectedTestTypes.length === 0) return [];
  
    // Get all individual fields from selected tests
    let variables = selectedTestTypes.flatMap(testId => {
      const testConfig = customTests.find(t => t.id === testId);
      if (!testConfig) return [];
      return testConfig.fields.filter(f => ['slider', 'number', 'likert', 'yes_no'].includes(f.type));
    });
  
    // Add a specific "Final Score" for each selected test that has one
    selectedTestTypes.forEach(testId => {
      const testConfig = customTests.find(t => t.id === testId);
      if (testConfig?.scoreCalculation && testConfig.scoreCalculation.method !== 'none') {
        variables.push({
          id: `finalScore-${testId}`, // Unique ID for each test's final score
          label: `Puntaje Final - ${testConfig.name}`,
          color: '#8b5cf6', // You might want to generate different colors
          type: 'number', // Treat it as a number for charting
          config: {}
        });
      }
    });
  
    // Remove duplicates based on the now-unique IDs
    const uniqueVariables = Array.from(new Map(variables.map(item => [item.id, item])).values());
    return uniqueVariables;
  
  }, [selectedTestTypes, customTests]);

  const chartData = useMemo(() => {
    const sortedResults = [...filteredResults].sort((a, b) => new Date(a.session_date).getTime() - new Date(b.session_date).getTime());
    
    if (patientFilter !== 'all') {
      // Individual patient view
      return sortedResults.map(r => {
        const formattedDate = new Date(r.session_date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
        const dataPoint: { [key: string]: any } = { date: formattedDate, patientName: r.patient_name };
        
        for (const key in r.scores) {
          const value = r.scores[key];
          if (typeof value === 'number' || (typeof value === 'string' && !isNaN(Number(value)))) {
            dataPoint[key] = Number(value);
          }
        }
        if (r.finalScore !== undefined) {
          dataPoint[`finalScore-${r.test_type}`] = r.finalScore;
        }
        return dataPoint;
      });
    } else {
      // Aggregated group view
      const groupedByDate: Record<string, { [key: string]: { sum: number, count: number } }> = {};

      for (const r of sortedResults) {
        const formattedDate = new Date(r.session_date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
        if (!groupedByDate[formattedDate]) {
          groupedByDate[formattedDate] = {};
        }

        const processScore = (key: string, value: any) => {
          const numericValue = Number(value);
          if (isNaN(numericValue)) return;

          if (!groupedByDate[formattedDate][key]) {
            groupedByDate[formattedDate][key] = { sum: 0, count: 0 };
          }
          groupedByDate[formattedDate][key].sum += numericValue;
          groupedByDate[formattedDate][key].count++;
        };

        for (const key in r.scores) {
          processScore(key, r.scores[key]);
        }
        if (r.finalScore !== undefined) {
          processScore(`finalScore-${r.test_type}`, r.finalScore);
        }
      }
      
      return Object.keys(groupedByDate).map(date => {
        const avgData: { [key: string]: any } = { date };
        for (const key in groupedByDate[date]) {
          avgData[key] = groupedByDate[date][key].sum / groupedByDate[date][key].count;
        }
        return avgData;
      });
    }
  }, [filteredResults, patientFilter]);

  const selectedTestConfigs = useMemo(() => {
    if (selectedTestTypes.length === 0) return [];
    return selectedTestTypes.map(id => customTests.find(t => t.id === id)).filter(t => t !== undefined) as CustomTest[];
  }, [selectedTestTypes, customTests]);

    const handleExport = () => {
    const csvData = convertToCSV(filteredResults, customTests);
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `resultados_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
  };
  
    const handleDeleteResult = async (resultId: string) => {
        setIsLoading(true);
        try {
          await deleteTestResult(resultId);
          toast({ title: 'Éxito', description: 'El registro del test ha sido eliminado.' });
        } catch (error) {
          console.error("Error deleting result: ", error);
          toast({ variant: 'destructive', title: 'Error', description: 'No se pudo eliminar el registro.' });
        } finally {
          setIsLoading(false);
        }
    };


  const isAggregatedView = patientFilter === 'all';

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Resultados de Evaluaciones</CardTitle>
          <CardDescription>Filtra y visualiza los resultados de los tests completados. Puedes ver datos individuales o promedios de grupo.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap gap-4">
            <Select value={patientFilter} onValueChange={setPatientFilter}>
              <SelectTrigger className="w-[200px]"><SelectValue placeholder="Todos los Pacientes" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los Pacientes (Agregado)</SelectItem>
                {patientOptions.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
              </SelectContent>
            </Select>
             <Button onClick={handleExport} variant="outline" disabled={filteredResults.length === 0}>
              <Download className="mr-2 h-4 w-4" />
              Exportar a CSV
            </Button>
          </div>
          <div>
            <h4 className="font-semibold mb-2">Tests a Mostrar</h4>
            <div className="flex flex-wrap gap-4 p-4 border rounded-md">
                {testTypeOptions.map(t => (
                    <div key={t.value} className="flex items-center space-x-2">
                        <Checkbox id={`test-type-${t.value}`} checked={!!testTypeFilter[t.value]} onCheckedChange={checked => setTestTypeFilter(prev => ({...prev, [t.value]: !!checked}))} />
                        <label htmlFor={`test-type-${t.value}`} className="text-sm">{t.label}</label>
                    </div>
                ))}
            </div>
          </div>
          {selectedTestTypes.length > 0 && (
            <div>
              <h4 className="font-semibold mb-2">Variables a Mostrar</h4>
              <div className="flex flex-wrap gap-4 p-4 border rounded-md">
                {availableVariables.length > 0 ? availableVariables.map(v => (
                  <div key={v.id} className="flex items-center space-x-2">
                    <Checkbox id={`var-${v.id}`} checked={!!selectedVariables[v.id]} onCheckedChange={checked => setSelectedVariables(prev => ({...prev, [v.id]: !!checked}))} />
                    <label htmlFor={`var-${v.id}`} className="text-sm" style={{ color: v.color }}>{v.label}</label>
                  </div>
                )) : <p className="text-sm text-muted-foreground">Este test no contiene variables graficables (slider, numéricas, likert).</p>}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      
      {chartData.length > 0 && Object.keys(selectedVariables).some(k => selectedVariables[k]) && (
        <Card>
            <CardHeader><CardTitle>Visualización Gráfica</CardTitle></CardHeader>
            <CardContent className="grid lg:grid-cols-2 gap-8">
                <div>
                    <h3 className="text-lg font-semibold mb-4">{isAggregatedView ? "Evolución Promedio del Grupo" : "Evolución por Sesiones"}</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis domain={[0, 'auto']} />
                            <Tooltip />
                            <Legend />
                            {availableVariables.filter(v => selectedVariables[v.id]).map(v => (
                                <Line key={v.id} type="monotone" dataKey={v.id} name={v.label} stroke={v.color} strokeWidth={2} />
                            ))}
                            {selectedTestConfigs.map(testConfig => 
                                testConfig?.cutoffScore ? (
                                <ReferenceLine key={`cutoff-${testConfig.id}`} y={testConfig.cutoffScore} label={{ value: `Corte (${testConfig.name})`, position: 'insideTopRight' }} stroke="hsl(var(--destructive))" strokeDasharray="3 3" />
                            ) : null)}
                        </LineChart>
                    </ResponsiveContainer>
                </div>
                 <div>
                    <h3 className="text-lg font-semibold mb-4">{isAggregatedView ? "Comparación Promedio de Áreas" : "Comparación de Áreas"}</h3>
                     <ResponsiveContainer width="100%" height={300}>
                         <BarChart data={chartData}>
                             <CartesianGrid strokeDasharray="3 3" />
                             <XAxis dataKey="date" />
                             <YAxis domain={[0, 'auto']} />
                             <Tooltip />
                             <Legend />
                             {availableVariables.filter(v => selectedVariables[v.id]).map(v => (
                                <Bar key={v.id} dataKey={v.id} name={v.label} fill={v.color} />
                             ))}
                             {selectedTestConfigs.map(testConfig => 
                                testConfig?.cutoffScore ? (
                                <ReferenceLine key={`cutoff-bar-${testConfig.id}`} y={testConfig.cutoffScore} label={{ value: `Corte (${testConfig.name})`, position: 'insideTopRight' }} stroke="hsl(var(--destructive))" strokeDasharray="3 3" />
                             ) : null)}
                         </BarChart>
                     </ResponsiveContainer>
                 </div>
            </CardContent>
        </Card>
      )}

      {patientFilter && patientFilter !== 'all' && user.role === 'admin' &&
        <Card>
            <CardHeader><CardTitle>Análisis Clínico con IA</CardTitle></CardHeader>
            <CardContent>
                <ClinicalAnalysis patientName={patientFilter} testResults={filteredResults} clinicalInfo={clinicalInfo[patientFilter]} />
            </CardContent>
        </Card>
      }

      <Card>
        <CardHeader><CardTitle>Historial de Evaluaciones</CardTitle></CardHeader>
        <CardContent>
            <div className="space-y-4">
                {filteredResults.length > 0 ? filteredResults.map(r => (
                    <div key={r.id} className="border p-4 rounded-lg">
                        <div className="flex justify-between items-start">
                            <div>
                                <h4 className="font-semibold">{r.patient_name}</h4>
                                <p className="text-sm text-muted-foreground">{new Date(r.session_date).toLocaleDateString('es-ES')} - {testTypeOptions.find(t=>t.value === r.test_type)?.label}</p>
                            </div>
                            <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <Button variant="destructive" size="sm" disabled={isLoading}><Trash2 className="mr-2 h-4 w-4"/>Eliminar</Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle>
                                        <AlertDialogDescription>Se eliminará este registro de test permanentemente.</AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleDeleteResult(r.id)}>Eliminar</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                        <div className="flex flex-wrap gap-4 mt-2">
                            {r.finalScore !== undefined && r.finalScore !== null && (
                              <div className="text-sm">
                                <span className="font-medium" style={{color: '#8b5cf6'}}>Puntaje Final - {customTests.find(t=>t.id === r.test_type)?.name}: </span>
                                <span>{typeof r.finalScore === 'number' ? r.finalScore.toFixed(2) : r.finalScore}</span>
                              </div>
                            )}
                            {Object.entries(r.scores).map(([key, value]) => {
                                const variable = customTests.flatMap(t => t.fields).find(v => v.id === key);
                                return (
                                <div key={key} className="text-sm">
                                    <span className="font-medium" style={{color: variable?.color}}>{variable?.label || key}: </span>
                                    <span>{Array.isArray(value) ? value.join(', ') : String(value)}</span>
                                </div>
                            )})}
                        </div>
                        {r.notes && <p className="text-sm mt-2 pt-2 border-t"><strong>Notas:</strong> {r.notes}</p>}
                    </div>
                )) : <p className="text-muted-foreground text-center py-8">No hay resultados para los filtros seleccionados.</p>}
            </div>
        </CardContent>
      </Card>
    </div>
  );
}
