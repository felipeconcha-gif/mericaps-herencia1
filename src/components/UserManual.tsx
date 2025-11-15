
"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HelpCircle } from "lucide-react";
import { ScrollArea } from "./ui/scroll-area";

export function UserManual() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary">
          <HelpCircle className="h-4 w-4" />
          <span>Manual de Usuario</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl h-[90vh]">
        <DialogHeader>
          <DialogTitle className="text-2xl">Manual de Usuario de MERICAPS</DialogTitle>
          <DialogDescription>
            Una guía completa para aprovechar al máximo la plataforma.
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="h-full pr-6">
          <div className="space-y-6 text-sm">
            <section>
              <h3 className="font-semibold text-lg mb-2">1. Acceso a la Plataforma</h3>
              <p>Para ingresar a MERICAPS, necesitas un código de acceso único. Existen tres roles principales:</p>
              <ul className="list-disc list-inside space-y-1 mt-2">
                <li><strong>Paciente:</strong> Recibe un código de su terapeuta para completar los tests asignados.</li>
                <li><strong>Terapeuta:</strong> Tiene su propio código para gestionar pacientes y aplicar tests.</li>
                <li><strong>Supervisor:</strong> Tiene su propio código para supervisar a un grupo de terapeutas y sus pacientes.</li>
                <li><strong>Administrador:</strong> Accede con correo y contraseña de Firebase para una gestión total.</li>
              </ul>
            </section>

            <section>
              <h3 className="font-semibold text-lg mb-2">2. Panel de Profesionales (Terapeutas y Supervisores)</h3>
              <p>Al iniciar sesión, los profesionales acceden a un panel con varias pestañas:</p>
              
              <h4 className="font-semibold mt-4">Panel Clínico Rápido</h4>
              <p>Un resumen de métricas clave de tus pacientes para guiar la atención, incluyendo alertas, asistencia y evolución de puntajes.</p>

              <h4 className="font-semibold mt-4">Nuevo Test</h4>
              <p>Permite aplicar un test a un paciente durante una sesión. Selecciona un test, completa el nombre del paciente, la fecha, y llena las respuestas. El sistema guardará el resultado y creará un código de paciente si no existe.</p>

              <h4 className="font-semibold mt-4">Resultados</h4>
              <p>Visualiza, filtra y exporta todos los resultados de los tests. Puedes filtrar por paciente, tipo de test y variables específicas para generar gráficos de evolución. Los resultados pueden ser exportados a formato CSV.</p>

              <h4 className="font-semibold mt-4">Pacientes</h4>
              <p>Gestiona todo lo relacionado con tus pacientes:</p>
              <ul className="list-disc list-inside space-y-1 mt-2">
                <li><strong>Crear Código:</strong> Genera nuevos códigos de acceso para pacientes, asignando tests específicos y un terapeuta.</li>
                <li><strong>Listado de Códigos:</strong> Consulta, copia y comparte los códigos de tus pacientes.</li>
                <li><strong>Información Clínica:</strong> Registra y actualiza objetivos de trabajo, diagnósticos y notas para cada paciente. También puedes registrar inasistencias desde aquí.</li>
                <li><strong>Recordatorios:</strong> Programa recordatorios de tests para tus pacientes.</li>
              </ul>

              <h4 className="font-semibold mt-4">Editor (Supervisores y Admin)</h4>
              <p>Crea o modifica tests personalizados. Define preguntas, tipos de respuesta (escala, texto, etc.), y configuraciones de puntuación. Puedes establecer umbrales de alerta para preguntas críticas.</p>

              <h4 className="font-semibold mt-4">Roles (Supervisores y Admin)</h4>
              <p>Crea y administra cuentas para Terapeutas y Supervisores. Asigna terapeutas a un supervisor para una gestión estructurada.</p>
              
              <h4 className="font-semibold mt-4">Configuración (Admin)</h4>
              <p>Personaliza la apariencia (colores, logo) de la aplicación.</p>

               <h4 className="font-semibold mt-4">Migración (Admin)</h4>
              <p>Proporciona una guía para clonar la aplicación y configurarla con tu propio proyecto de Firebase.</p>
            </section>

            <section>
              <h3 className="font-semibold text-lg mb-2">3. Funcionalidades Clave</h3>
              <h4 className="font-semibold mt-4">Alertas Clínicas</h4>
              <p>Al crear o editar una pregunta en el Editor, puedes activar una alerta. Si la respuesta de un paciente a esa pregunta alcanza o supera el umbral definido, se generará una notificación inmediata (toast) para el profesional, permitiendo una rápida intervención.</p>

              <h4 className="font-semibold mt-4">Almacenamiento de Datos</h4>
              <p>Actualmente, la aplicación funciona en un modo de "almacenamiento local". Todos los datos (tests, resultados, pacientes, etc.) se guardan directamente en tu navegador. Esto es rápido y privado. El botón "Actualizar Datos" simplemente confirma que estás usando la información guardada localmente.</p>
            </section>
             <section>
              <h3 className="font-semibold text-lg mb-2">4. Panel de Paciente</h3>
              <p>Al ingresar con su código, el paciente verá una pantalla de bienvenida con la lista de tests que tiene asignados. Solo debe hacer clic en uno para comenzar a responder. Al finalizar, los resultados se envían automáticamente a su terapeuta.</p>
            </section>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
