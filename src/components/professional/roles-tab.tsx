
"use client";

import { useState, useMemo } from 'react';
import type { PatientCode, Supervisor, Therapist, User } from '@/lib/definitions';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Plus, ArrowLeft } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { saveProfessional, deleteProfessional as deleteProfessionalFromDb } from '@/lib/firestore-actions';


interface RolesTabProps {
  supervisors: Supervisor[];
  therapists: Therapist[];
  onProfessionalsUpdate: () => void;
  user: User;
}

export function RolesTab({ supervisors = [], therapists = [], onProfessionalsUpdate, user }: RolesTabProps) {
  const { toast } = useToast();
  const [view, setView] = useState<'list' | 'form'>('list');
  const [editingProfessional, setEditingProfessional] = useState<Partial<Supervisor | Therapist> | null>(null);
  const [role, setRole] = useState<'supervisor' | 'therapist'>('therapist');

  const [name, setName] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [email, setEmail] = useState('');
  const [expiry, setExpiry] = useState('');
  const [department, setDepartment] = useState('');
  const [assignedTherapists, setAssignedTherapists] = useState<Record<string, boolean>>({});

  const [isLoading, setIsLoading] = useState(false);

  // Filter therapists based on the supervisor's department
  const therapistsInDepartment = useMemo(() => {
    if (user.role === 'supervisor' && 'department' in user.data) {
        return (therapists || []).filter(t => t.department === user.data.department);
    }
    return therapists || []; // Admins see all
  }, [therapists, user]);


  const handleShowForm = (prof: Supervisor | Therapist | null = null) => {
    if (prof) {
      const isSupervisor = 'assignedTherapists' in prof;
      setEditingProfessional(prof);
      setRole(isSupervisor ? 'supervisor' : 'therapist');
      setName(prof.name);
      setCustomCode(prof.code);
      setEmail(prof.email || '');
      setExpiry(prof.expiry || '');
      setDepartment(prof.department || (isSupervisor && user.role === 'supervisor' ? user.data.department : ''));
      
      if (isSupervisor && prof.assignedTherapists) {
        const assigned = prof.assignedTherapists.reduce((acc, id) => {
          acc[id] = true;
          return acc;
        }, {} as Record<string, boolean>);
        setAssignedTherapists(assigned);
      } else {
        setAssignedTherapists({});
      }
    } else {
      // Reset form for new professional
      setEditingProfessional(null);
      setName('');
      setCustomCode('');
      setEmail('');
      setExpiry('');
      // Pre-fill department for supervisors
      setDepartment(user.role === 'supervisor' ? user.data.department : '');
      setAssignedTherapists({});
      setRole('therapist');
    }
    setView('form');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (!name.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'El nombre es obligatorio.' });
      setIsLoading(false);
      return;
    }

    let code = customCode.trim().toUpperCase();
    if (!code && !editingProfessional) {
      const prefix = role === 'supervisor' ? 'SUP' : 'TER';
      const namePart = name.split(' ')[0].toUpperCase().substring(0, 5);
      const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
      code = `${prefix}-${namePart}-${datePart}`;
    }

    const professionalId = editingProfessional?.id || Date.now().toString();
    const isNew = !editingProfessional;
    
    let professionalData: Supervisor | Therapist;

    if (role === 'supervisor') {
      professionalData = {
        id: professionalId,
        code: editingProfessional?.code || code,
        name,
        email: email || null,
        department: department || null,
        expiry: expiry || null,
        created: editingProfessional?.created || new Date().toISOString(),
        assignedTherapists: Object.keys(assignedTherapists).filter(key => assignedTherapists[key]),
      };
    } else {
       professionalData = {
        id: professionalId,
        code: editingProfessional?.code || code,
        name,
        email: email || null,
        department: department || null,
        expiry: expiry || null,
        created: editingProfessional?.created || new Date().toISOString(),
      };
    }

    try {
        await saveProfessional(professionalData, role, isNew);
        toast({ title: 'Éxito', description: `Profesional ${isNew ? 'creado' : 'actualizado'} en la base de datos.` });
        onProfessionalsUpdate();
        setView('list');
    } catch (error) {
        console.error("Error saving professional:", error);
        toast({variant: 'destructive', title: 'Error', description: 'No se pudo guardar el profesional.'})
    } finally {
        setIsLoading(false);
    }
  };
  
  const handleDelete = async (id: string, roleToDelete: 'supervisor' | 'therapist') => {
     setIsLoading(true);
      try {
        await deleteProfessionalFromDb(id, roleToDelete);
        toast({ title: 'Éxito', description: "Profesional eliminado de la base de datos." });
        onProfessionalsUpdate();
      } catch (error) {
        console.error("Error deleting professional:", error);
        toast({ variant: 'destructive', title: 'Error', description: "No se pudo eliminar el profesional." });
      } finally {
        setIsLoading(false);
      }
  }

  const renderList = () => (
    <Card>
      <CardHeader>
        <div className="flex justify-between items-center">
          <CardTitle>Gestión de Roles</CardTitle>
           {user.role !== 'therapist' && (
             <Button onClick={() => handleShowForm()}><Plus className="mr-2 h-4 w-4"/>Crear Profesional</Button>
           )}
        </div>
        <CardDescription>Crea y gestiona cuentas para Terapeutas y Supervisores.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {user.role !== 'therapist' && (
          <div>
              <h3 className="text-lg font-semibold mb-2">Supervisores</h3>
              {supervisors.filter(s => user.role === 'admin' || s.id === user.id).length > 0 ? supervisors.filter(s => user.role === 'admin' || s.id === user.id).map(s => {
                const isExpired = s.expiry && new Date(s.expiry) < new Date();
                return (
                  <div key={s.id} className={`border rounded-lg p-4 mb-2 ${isExpired ? 'bg-destructive/10 border-destructive/20' : ''}`}>
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-semibold flex items-center gap-2">{s.name} {isExpired && <span className="text-xs bg-destructive text-destructive-foreground px-2 py-0.5 rounded-full">Expirado</span>}</h4>
                        <p className="font-code text-primary">{s.code}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleShowForm(s)}>Editar</Button>
                        {user.role === 'admin' && (
                          <AlertDialog>
                              <AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={isLoading}>Eliminar</Button></AlertDialogTrigger>
                              <AlertDialogContent>
                                  <AlertDialogHeader><AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle><AlertDialogDescription>Se eliminará al supervisor {s.name}.</AlertDialogDescription></AlertDialogHeader>
                                  <AlertDialogFooter>
                                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDelete(s.id, 'supervisor')}>Eliminar</AlertDialogAction>
                                  </AlertDialogFooter>
                              </AlertDialogContent>
                          </AlertDialog>
                        )}
                      </div>
                    </div>
                     <div className="mt-2 text-sm">
                      <p className="font-medium">Terapeutas asignados:</p>
                      <div className="flex flex-wrap gap-2 mt-1">
                          {s.assignedTherapists && s.assignedTherapists.length > 0 ? s.assignedTherapists.map(id => (
                              <span key={id} className="text-xs bg-secondary px-2 py-1 rounded-full">{(therapists || []).find(t => t.id === id)?.name || 'N/A'}</span>
                          )) : <p className="text-xs text-muted-foreground">Ninguno</p>}
                      </div>
                     </div>
                  </div>
                )
              }) : <p className="text-muted-foreground text-center py-4">No hay supervisores creados.</p>}
          </div>
        )}
        <div>
            <h3 className="text-lg font-semibold mb-2">Terapeutas</h3>
            {therapistsInDepartment.length > 0 ? therapistsInDepartment.map(t => {
              const isExpired = t.expiry && new Date(t.expiry) < new Date();
              return (
                <div key={t.id} className={`border rounded-lg p-4 mb-2 ${isExpired ? 'bg-destructive/10 border-destructive/20' : ''}`}>
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-semibold flex items-center gap-2">{t.name} {isExpired && <span className="text-xs bg-destructive text-destructive-foreground px-2 py-0.5 rounded-full">Expirado</span>}</h4>
                      <p className="font-code text-primary">{t.code}</p>
                    </div>
                    {user.role !== 'therapist' && (
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => handleShowForm(t)}>Editar</Button>
                        <AlertDialog>
                            <AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={isLoading}>Eliminar</Button></AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader><AlertDialogTitle>¿Confirmar eliminación?</AlertDialogTitle><AlertDialogDescription>Se eliminará al terapeuta {t.name}.</AlertDialogDescription></AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancelar</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDelete(t.id, 'therapist')}>Eliminar</AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}
                  </div>
                </div>
              )
            }) : <p className="text-muted-foreground text-center py-4">No hay terapeutas en este departamento.</p>}
        </div>
      </CardContent>
    </Card>
  );

  const renderForm = () => (
     <Card>
      <CardHeader className="flex flex-row justify-between items-center">
        <CardTitle>{editingProfessional ? 'Editando Profesional' : 'Crear Nuevo Profesional'}</CardTitle>
        <Button variant="ghost" onClick={() => setView('list')}><ArrowLeft className="mr-2 h-4 w-4"/> Volver</Button>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid md:grid-cols-3 gap-4">
            <div><Label htmlFor="professional-name">Nombre</Label><Input id="professional-name" value={name} onChange={e => setName(e.target.value)} required /></div>
            <div><Label htmlFor="professional-code">Código (Opcional si es nuevo)</Label><Input id="professional-code" value={customCode} onChange={e => setCustomCode(e.target.value)} className="font-code uppercase" disabled={!!editingProfessional}/></div>
            <div>
              <Label htmlFor="professional-role">Rol</Label>
              <Select value={role} onValueChange={(v) => setRole(v as 'supervisor' | 'therapist')} disabled={!!editingProfessional}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                      <SelectItem value="therapist">Terapeuta</SelectItem>
                      <SelectItem value="supervisor">Supervisor</SelectItem>
                  </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
             <div><Label htmlFor="professional-email">Email (Opcional)</Label><Input id="professional-email" type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
             <div>
                <Label htmlFor="professional-department">Departamento (Opcional)</Label>
                <Input id="professional-department" value={department} onChange={e => setDepartment(e.target.value)} disabled={user.role === 'supervisor' && !editingProfessional} />
             </div>
          </div>
          <div><Label htmlFor="professional-expiry">Válido hasta (Opcional)</Label><Input id="professional-expiry" type="date" value={expiry} onChange={e => setExpiry(e.target.value)} /></div>
          
          {role === 'supervisor' && (
            <div>
              <Label>Terapeutas Asignados</Label>
              <div className="p-4 border rounded-lg bg-secondary/30 grid grid-cols-2 md:grid-cols-3 gap-3 max-h-48 overflow-y-auto">
                {therapistsInDepartment.map(t => (
                  <div key={t.id} className="flex items-center space-x-2">
                    <Checkbox id={`therapist-${t.id}`} checked={!!assignedTherapists[t.id]} onCheckedChange={checked => setAssignedTherapists(prev => ({...prev, [t.id]: !!checked}))} />
                    <label htmlFor={`therapist-${t.id}`} className="text-sm font-medium">{t.name}</label>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-4">
            <Button type="submit" disabled={isLoading}>{isLoading ? 'Guardando...' : 'Guardar'}</Button>
            <Button variant="outline" type="button" onClick={() => setView('list')}>Cancelar</Button>
          </div>
        </form>
      </CardContent>
     </Card>
  );

  return view === 'list' ? renderList() : renderForm();
}
