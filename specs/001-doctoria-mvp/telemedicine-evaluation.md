# Evaluación de integración de telemedicina (WebRTC / proveedor de videollamadas)

Estado: **evaluación/diseño — NO implementado en el MVP**. Fecha: 2026-11-30.
Alcance: consultas remotas vinculadas a una `Cita` existente. No sustituye al criterio médico ni decide clínicamente.

## 1. Contexto y restricciones

DoctorIA es una capa asistiva sobre historiales clínicos. Cualquier videoconsulta debe respetar:

- **Human-in-the-loop:** el médico revisa y confirma; la IA no decide.
- **P5:** en producción solo datos reales cifrados; en dev/demo solo sintéticos (`PAC-NNN`). Sin PII en logs ni en el repo.
- **RNF-002:** `AuditLog` registra acciones/estados/metadata, nunca contenido clínico. Una videollamada NO se audita con transcripción, grabación ni notas.
- **R-10:** toda operación patient-scoped verifica `MedicoPatientAccess` en servidor (`assertMedicoPatientAccess`).
- **Sin integraciones externas de pago** en el MVP (AGENTS.md regla 8). La telemedicina queda fuera del MVP salvo decisión explícita y presupuesto aprobado.

## 2. Opciones evaluadas

| Opción | Descripción | Ventajas | Riesgos / coste | Esfuerzo |
| --- | --- | --- | --- | --- |
| **A. WebRTC propio (LiveKit self-hosted / mediasoup)** | SFU desplegado en nuestra infraestructura; cliente React con `livekit-client`. | Control total de datos y residencia; sin coste por minuto de proveedor; personalizable. | Operar SFU/TURN, TLS, escalado y observabilidad; cumplimiento de cifrado y backups; on-call. Requiere DevOps dedicado. | Alto (4–8 semanas) |
| **B. Proveedor gestionado (Agora, Daily, Twilio Video)** | SDK cliente + sala efímera creada desde el servidor. | time-to-market bajo; TURN/SFU gestionado; métricas y grabación opcional del proveedor. | Coste por minuto/usuario; revisar BAA/DPA, región de datos y retención de grabaciones; dependencia de tercero. | Medio (2–3 semanas) |
| **C. WebRTC nativo punto a punto (sin SFU)** | `RTCPeerConnection` directo entre médico y paciente con señalización propia. | Sin terceros ni infra de medios; bajo coste. | Se degrada con >2 participantes y NAT restrictivo; señalización y TURN propios; complejidad de compatibilidad. | Medio-alto (3–5 semanas) |
| **D. Diferir (recomendado para el MVP)** | No integrar video; mantener agenda y notas clínicas, con enlace a proveedor externo Si se requiere. | Cero riesgo de privacidad/facturación; foco en estabilizar RF/RNF actuales. | La consulta remota debe resolverse fuera de DoctorIA hasta la siguiente fase. | Nulo |

## 3. Recomendación

**Adoptar D para el MVP** y preparar la interfaz (no la implementación) para B en una fase posterior:

1. Definir un contrato desacoplado `TeleconsultationProvider` en `app/src/clinical/services/` con `createSession(citaId)`, `join(sessionId, role)` y `endSession(sessionId)`.
2. Si se aprueba presupuesto y se firma DPA/BAA, elegir **B (proveedor gestionado)** con región de datos en la UE y grabación desactivada por defecto. Evitar el modo A salvo que exista equipo DevOps y requerimiento de residencia estricta.
3. Toda sesión debe estar ligada a una `Cita` **confirmada** y a un `MedicoPatientAccess` vigente; el paciente solo accede a su propia cita.
4. Consentimiento informado explícito antes de entrar a la sala (`consentAt`), sin almacenar transcripción.

## 4. Modelo de datos propuesto (fase posterior)

```
model TeleconsultationSession {
  id         String   @id @default(uuid())
  citaId     String   @unique
  cita       Cita     @relation(fields: [citaId], references: [id])
  provider   String            // Agora | Daily | Twilio | LiveKit
  roomRef    String            // referencia opaca de sala (NUNCA token)
  status     String   @default("CREATED") // CREATED | ACTIVE | ENDED | CANCELLED
  consentAt  DateTime?
  startedAt  DateTime?
  endedAt    DateTime?
  createdAt  DateTime @default(now())
}
```

`AuditLog` solo con `action` (`START_TELECONSULTATION`, `END_TELECONSULTATION`), `resourceType: "CITA"`, `metadata: { sessionId, status }`. Sin URLs con tokens, sin nombres, sin grabaciones.

## 5. Checklist de seguridad y privacidad

- [ ] Verificar `MedicoPatientAccess` en servidor antes de crear/join/end.
- [ ] Tokens de sala efímeros, emitidos por servidor y nunca persistidos ni logueados.
- [ ] Cifrado en tránsito (DTLS/SRTP) y HTTPS obligatorio.
- [ ] `sendDefaultPii: false` en Sentry; `beforeSend` sin breadcrumbs ni user (ya aplicado al observabilidad).
- [ ] Grabación desactivada por defecto; si se activa, consentimiento explícito y política de retención documentada.
- [ ] Sin PII en logs: solo `sessionId`, `citaId`, estados y códigos de error.
- [ ] Dependentes: la sesión sigue ligada al titular (`Cita.patientId`); `familiarDependienteId` solo indicador de quién atiende.
- [ ] Evaluar accessibilidad (teclado, subtitulado bajo supervisión médica) y ancho de banda.

## 6. Decisiones pendientes (para el product owner)

- **PD-T1:** ¿Existe presupuesto para proveedor gestionado (coste por minuto) en la fase 2?
- **PD-T2:** ¿Residencia de datos requerida en UE o país específico? ¿BAA/DPA disponible?
- **PD-T3:** ¿Se permiten grabaciones? Si sí, ¿retención y consentimiento?
- **PD-T4:** ¿Teleconsulta con dependientes o solo titular?

Sin estas decisiones, no se añade dependencia de video al proyecto.
