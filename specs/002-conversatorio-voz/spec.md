# Feature Specification: Conversatorio con voz en la consulta

**Feature Branch**: `002-conversatorio-voz`

**Created**: 2026-12-16

**Status**: Draft

**Input**: User description: "Redacta la spec del conversatorio con voz en la sección de conversación de la consulta guiada por voz (ClinicalConsultationPage): micrófono, transcripción en vivo, chat, respuestas de DoctorIA y armado de la historia clínica, usando STT/TTS del navegador y OpenRouter free."

## Contexto y alcance

La consulta guiada por voz (`/clinical/consulta/:citaId`, vista **Conversación**) es la pantalla donde el médico atiende una cita en curso. Su apartado principal contiene:

- El panel de conversación (mensajes de la transcripción, lo que el médico escribe y los avisos de DoctorIA).
- Un campo de texto para que el médico agregue notas o indicaciones.
- El botón de micrófono para iniciar, pausar y reanudar la grabación.
- El botón **Armar historia clínica** para generar el borrador de la nota.

Esta especificación define el comportamiento completo del **conversatorio con voz** en ese apartado: escuchar y transcribir la conversación de la consulta, mostrar el diálogo en vivo, permitir aportes escritos y respuestas de DoctorIA —con voz cuando el navegador lo permita—, y transformar la conversación en un borrador de historia clínica que el médico revisa, edita y guarda explícitamente.

Fuera de alcance de esta especificación: la confirmación final de la nota con CIE-11 (pantalla de nota clínica), la emisión del certificado médico, la edición de medicamentos ya guardados, la separación automática de interlocutores (quién habla) y cualquier proveedor de voz distinto del servicio del navegador.

---

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Escuchar y transcribir la consulta en vivo (Priority: P1)

Como médico que atiende una cita en curso, quiero pulsar el micrófono y ver la conversación transcribirse en vivo en el panel de conversación, para registrar la consulta sin escribir y sin perder lo dicho al cambiar de sección o recargar la pantalla.

**Why this priority**: Es la base del conversatorio: sin captura y transcripción en vivo no existe materia prima para la historia clínica.

**Independent Test**: Abrir una cita en curso, pulsar el micrófono, hablar algunas frases y verificar que aparecen como mensajes de la conversación; pausar, reanudar, cambiar a otra sección (Historial/Certificado/Medicamentos) y volver; recargar la página y comprobar que la conversación sigue disponible.

**Acceptance Scenarios**:

1. **Given** una cita en estado `IN_PROGRESS` abierta por su médico y el micrófono disponible, **When** el médico pulsa el micrófono y habla, **Then** el texto provisional se muestra mientras se escucha y cada frase confirmada se agrega al panel de conversación como un mensaje con su hora.
2. **Given** la grabación activa, **When** el médico pulsa pausar, **Then** la transcripción se detiene, lo pendiente se conserva como frase y el botón permite reanudar.
3. **Given** la grabación activa, **When** el médico cambia a la vista Historial clínico, Certificado o Medicamentos, **Then** la grabación continúa y la pantalla muestra la píldora flotante del micrófono para volver a la conversación.
4. **Given** una conversación en curso, **When** el médico recarga la página, vuelve a la agenda y reingresa a la misma cita, o cambia de pestaña sin cerrarla, **Then** los mensajes de la conversación se conservan mientras la pestaña siga abierta y se limpian al guardar la historia o finalizar la cita.
5. **Given** una cita que no está en curso o un usuario que no es el médico de la cita, **When** intenta abrir o usar la consulta, **Then** el sistema no permite grabar ni muestra información clínica de la cita.

---

### User Story 2 - Aportar texto y conversar con DoctorIA (Priority: P2)

Como médico, quiero escribir notas o indicaciones en el campo de la conversación y que DoctorIA me responda en el panel —y también con voz cuando el navegador lo permita—, sin inventar datos clínicos y sin modificar la historia sin mi confirmación.

**Why this priority**: Completa la experiencia conversacional y de asistencia durante la consulta, manteniendo al médico en control.

**Independent Test**: Con una conversación activa o abierta, escribir una indicación en el campo de texto y enviarla; verificar que aparece como mensaje del médico y que DoctorIA responde con un aviso o propuesta basada únicamente en la conversación y el contexto autorizado del paciente. Repetir con la respuesta hablada activada.

**Acceptance Scenarios**:

1. **Given** la vista Conversación habilitada, **When** el médico escribe un texto y lo envía (botón o Enter), **Then** el mensaje aparece como "Médico" en el panel, el campo se limpia y el texto pasa a formar parte de la transcripción usada para armar la historia.
2. **Given** una pregunta o indicación del médico, **When** DoctorIA responde, **Then** su mensaje se muestra en el panel como "DoctorIA", etiquetado como asistido por IA y sin presentarse como diagnóstico definitivo; si la respuesta hablada está disponible, se pronuncia con la voz del navegador.
3. **Given** una respuesta de DoctorIA que propone contenido clínico (nota, adenda o cita), **When** el médico no confirma explícitamente, **Then** nada se consigna en la historia clínica ni se modifica la nota existente.
4. **Given** que el médico no desea oír respuestas habladas o el navegador no soporta síntesis de voz, **When** DoctorIA responde, **Then** la respuesta se muestra siempre como texto y la falta de voz no bloquea la conversación.
5. **Given** una orden o pregunta enviada al servicio de IA, **When** el servicio no responde o devuelve contenido inválido, **Then** la conversación sigue disponible, se informa al médico en lenguaje claro y las reglas locales de asistencia (sin IA) siguen funcionando.

---

### User Story 3 - Armar, revisar y guardar la historia clínica (Priority: P1)

Como médico, quiero que con un toque en **Armar historia clínica** DoctorIA transforme la conversación en un borrador editable de las secciones de la nota y medicamentos, y quiero revisarlo, corregirlo y guardarlo yo mismo, conservando la transcripción íntegra como texto original.

**Why this priority**: Es el objetivo clínico del conversatorio y el punto donde se garantiza el human-in-the-loop y el original intacto.

**Independent Test**: Con una transcripción de prueba, pulsar **Armar historia clínica**, comprobar que se abre la pantalla de revisión con secciones y medicamentos propuestos, editar y quitar/añadir contenido, guardar, y verificar en la historia del paciente que la nota quedó en estado `REVIEWED` con el texto original completo y que los medicamentos solo se guardaron si estaban en la conversación.

**Acceptance Scenarios**:

1. **Given** una cita en curso con transcripción o texto del médico, **When** pulsa **Armar historia clínica**, **Then** la grabación se pausa, se envía la conversación (incluida la frase provisional en curso) y se muestra el estado de análisis.
2. **Given** la respuesta de DoctorIA, **When** termina el análisis, **Then** se abre la pantalla de revisión con las 5 secciones (Motivo de consulta, Nota clínica/evolución, Examen físico, Valoración clínica, Plan/indicaciones), los medicamentos propuestos y las alertas de fidelidad; el médico puede editar cualquier campo, quitar o agregar contenido.
3. **Given** la pantalla de revisión, **When** el médico guarda, **Then** el sistema crea en una sola operación la nota (estado `REVIEWED`, `originalText` = transcripción completa de la conversación) y solo los medicamentos que aparecen literalmente en la conversación; muestra un aviso de éxito y un mensaje de DoctorIA en el panel.
4. **Given** una conversación sin contenido para armar (vacía), **When** el médico intenta pulsar **Armar historia clínica**, **Then** la acción está deshabilitada o informa que falta conversación.
5. **Given** que el servicio de IA falla o supera el tiempo máximo, **When** el médico pulsa **Armar historia clínica**, **Then** se le ofrece completar la nota a mano con el texto de la conversación y puede seguir hasta guardar.
6. **Given** una cita en curso, **When** el médico pulsa **Finalizar** con conversación sin guardar o sin ninguna nota guardada en la cita, **Then** el sistema le pide revisar/guardar la historia antes de finalizar y no completa la cita hasta guardar.
7. **Given** el médico guarda la nota desde la revisión tras solicitar finalizar, **When** la nota queda guardada, **Then** la cita pasa a `COMPLETED`, se limpia el borrador de conversación y se vuelve a la agenda.

---

### User Story 4 - Privacidad, consentimiento y continuidad ante fallos de voz (Priority: P2)

Como médico y como paciente, necesitamos saber cómo se procesa la voz, consentir la transcripción antes de dictar y recibir mensajes claros cuando el navegador o el micrófono no permiten continuar.

**Why this priority**: Es una obligación constitucional (P5, RNF-002, Art. 12 LOPDP) y evita pérdida de datos o frustración cuando el entorno de voz falla.

**Independent Test**: Intentar iniciar el dictado sin aceptar el consentimiento; simular un navegador sin soporte de voz, permiso de micrófono denegado y errores de red del servicio de voz; revisar que los mensajes son claros y que los registros de auditoría no contienen texto clínico.

**Acceptance Scenarios**:

1. **Given** la primera vez que el médico pulsa el micrófono, **When** se solicita consentimiento para el dictado, **Then** la grabación no inicia hasta que el médico lo acepta, y el aviso indica que la voz se procesa con el servicio del navegador (en Chrome/Edge, Google/Microsoft), que la transcripción se envía a OpenRouter y que la transcripción íntegra se conserva como texto original de la nota.
2. **Given** un navegador sin soporte de entrada de voz (p. ej., Firefox), **When** el médico intenta grabar, **Then** no inicia la grabación y se muestra un mensaje claro recomendando Chrome o Edge.
3. **Given** un navegador que expone voz pero cuyo servicio falla por red (p. ej., Brave), **When** el médico intenta grabar, **Then** se muestra un mensaje que recomienda Chrome o Edge y se permite seguir escribiendo la conversación a mano.
4. **Given** un permiso de micrófono denegado o un error de voz, **When** ocurre el fallo, **Then** el estado pasa a pausado con el motivo visible y el médico puede pausar/reanudar o continuar en modo texto; tras varios cierres rápidos seguidos de la sesión de voz se deja de reintentar y se avisa.
5. **Given** cualquier operación de la consulta (análisis, guardado, actualización de cita, inicio de sesión), **When** se escribe la auditoría, **Then** el registro guarda solo acción, actor, estado y metadatos, nunca texto clínico ni transcripciones.
6. **Given** una cita en un entorno de demostración, **When** se muestra la pantalla de consulta, **Then** los pacientes son sintéticos (`PAC-NNN`) y no se muestran datos personales reales.

---

### Edge Cases

- El médico cambia de vista mientras está hablando: la grabación continúa y la transcripción sigue acumulándose al volver a Conversación.
- El médico pulsa **Armar historia clínica** mientras el micrófono está escuchando: se pausa la grabación y se incluye la frase provisional en curso en la transcripción enviada.
- El servicio de voz del navegador cierra la sesión por silencio largo: se reabre automáticamente sin intervención mientras el médico siga en grabación.
- El navegador cierra la sesión de voz repetidamente en poco tiempo (menos de 1,5 s): tras 3 cierres seguidos se detiene el reintento y se informa al médico.
- El médico pulsa el micrófono dos veces seguidas o vuelve a pulsar mientras se procesa: no se duplican mensajes ni operaciones.
- La IA tarda más de lo permitido (presupuesto de 25 s para armar la historia, 18 s para conversar, 6 s para interpretar órdenes de voz): se corta con mensaje claro y se ofrece la vía manual.
- El modelo de IA falla, devuelve JSON inválido o un 401/429/5xx: se reintenta según la tarea y se pasa a modelos gratuitos de respaldo; si aun así falla, no se pierde la conversación y se permite completar la nota a mano.
- Una propuesta de medicamento no aparece literalmente en la conversación: se descarta y se notifica en la revisión.
- El médico intenta guardar sin secciones completas: la revisión impide/advierte y exige completar o marcar "No aplica" según las reglas existentes.
- La conversación existe pero no hay nota guardada en la cita: **Finalizar** no completa la cita; pide guardar primero.
- El médico sale de la pantalla con la cita en curso: se ofrece "Volver a la consulta" mientras la cita siga en curso.
- Se recarga la página o se cierra la pestaña: la conversación sobrevive a la recarga (almacenamiento de sesión del navegador) y se descarta al cerrar la pestaña, al guardar la nota o al finalizar la cita.
- El servicio de IA no está configurado (sin clave válida) o el navegador bloquea el audio: la pantalla sigue operativa para escribir y completar la nota a mano.
- El médico usa el campo de texto durante la grabación: el mensaje escrito se agrega a la conversación sin interrumpir la escucha.
- Hay dos pestañas abiertas de la misma cita: los borradores de conversación de sesión son independientes por pestaña y no se mezclan.

---

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: El sistema MUST permitir al médico de la cita iniciar, pausar, reanudar y detener la escucha del micrófono desde la vista Conversación de la consulta en curso.
- **FR-002**: El sistema MUST transcribir la conversación en vivo usando la capacidad de dictado del navegador, mostrando texto provisional mientras se escucha y agregando cada frase confirmada como mensaje con hora al panel de conversación.
- **FR-003**: El sistema MUST conservar la grabación en curso y la transcripción al cambiar entre las vistas Conversación, Historial clínico, Certificado médico y Medicamentos, mostrando una píldora flotante minimizada del micrófono fuera de la vista Conversación.
- **FR-004**: El sistema MUST reabrir automáticamente la sesión de escucha cuando el servicio de voz del navegador la cierre por silencio largo mientras la grabación siga activa, y dejar de reintentar tras 3 cierres rápidos consecutivos informando al médico.
- **FR-005**: El sistema MUST permitir al médico escribir texto en el campo de la conversación y agregarlo como mensaje propio ("Médico"), que forma parte de la transcripción usada para armar la historia.
- **FR-006**: El sistema MUST mostrar los mensajes de la conversación diferenciando su origen (Médico, Conversación, DoctorIA) con etiqueta visible, hora y estado vacío explicativo cuando aún no hay mensajes.
- **FR-007**: El sistema MUST responder a las interacciones del médico en la conversación con mensajes de DoctorIA cuando la asistencia por IA esté disponible, etiquetados como asistidos por IA, sin emitir diagnósticos definitivos y sin inventar datos clínicos.
- **FR-008**: El sistema MUST pronunciar las respuestas de DoctorIA con la voz del navegador cuando el médico lo tenga habilitado y el navegador lo soporte; si no hay soporte o el médico lo desactiva, la respuesta MUST mostrarse siempre como texto sin bloquear la conversación.
- **FR-009**: El sistema MUST pausar la escucha mientras DoctorIA habla y reanudarla al terminar, para evitar que el micrófono capture la propia voz del asistente.
- **FR-010**: Toda propuesta de contenido clínico de DoctorIA (nota, adenda o cita) MUST mostrarse como propuesta pendiente y NUNCA escribirse en la historia clínica sin confirmación explícita del médico.
- **FR-011**: El botón **Armar historia clínica** MUST estar habilitado solo con una cita en curso y conversación o texto presentes; al pulsarlo MUST pausar la grabación e incluir la frase provisional en curso.
- **FR-012**: Al pulsar **Armar historia clínica**, el sistema MUST enviar la transcripción (y lo escrito por el médico, excluyendo avisos de DoctorIA) al servicio de IA para obtener una propuesta de las 5 secciones de la nota y medicamentos, con presupuesto máximo de 25 segundos, y presentarla en la pantalla de revisión para edición libre.
- **FR-013**: Los medicamentos propuestos MUST aceptarse solo si aparecen literalmente en la conversación; los que no cumplan MUST descartarse y señalarse en la revisión.
- **FR-014**: Al guardar la revisión, el sistema MUST crear en una sola operación la nota clínica en estado `REVIEWED` con `originalText` igual a la transcripción completa de la conversación, junto con los medicamentos validados, y registrar auditoría sin contenido clínico.
- **FR-015**: El sistema MUST ofrecer completar la nota manualmente con el texto de la conversación cuando el análisis de IA falle o supere el tiempo máximo, sin perder la conversación.
- **FR-016**: El sistema MUST conservar el borrador de conversación por cita en el almacenamiento de sesión del navegador mientras la pestaña esté abierta y MUST limpiarlo al guardar la historia o finalizar la cita.
- **FR-017**: El sistema MUST impedir finalizar una cita en curso si existe conversación sin guardar o si no hay ninguna nota guardada en la cita; en tal caso MUST ofrecer revisar y guardar la historia antes de finalizar, y tras guardar finalizar la cita y volver a la agenda.
- **FR-018**: El sistema MUST mostrar la cita solo al médico autenticado de esa cita y MUST impedir el uso de la consulta por otros roles o usuarios; las operaciones de guardado y auditoría se verifican en servidor.
- **FR-019**: El sistema MUST registrar en auditoría solo acción, actor, estados y metadatos de las operaciones de la consulta, nunca texto clínico, transcripciones ni audio.
- **FR-020**: El sistema MUST solicitar consentimiento explícito antes de iniciar el dictado e informar que la voz se procesa con el servicio del navegador, que la transcripción se envía a OpenRouter y que el texto original se conserva íntegro.
- **FR-021**: El sistema MUST mostrar mensajes claros y accionables ante navegador sin soporte de voz, permiso de micrófono denegado o errores de red del servicio de voz, recomendando Chrome o Edge cuando corresponda y permitiendo continuar en modo texto.
- **FR-022**: El sistema MUST usar el modelo gratuito configurado (`openrouter/free` para las tareas de voz y notas/copiloto) con perfiles de tiempo por tarea (voz 6 s, copiloto 18 s, notas 25 s), reintentos limitados y modelos gratuitos de respaldo; un fallo de IA MUST degradar a la operación manual sin romper la consulta.
- **FR-023**: Las respuestas y órdenes de voz interpretadas por IA MUST validarse contra reglas de fidelidad: la IA solo clasifica órdenes y copia fragmentos literales, nunca redacta ni completa contenido clínico.
- **FR-024**: El sistema MUST mantener la conversación y las notas solo con pacientes sintéticos en desarrollo/demostración y MUST aplicar cifrado y protección equivalente en producción para datos reales conforme a P5.

### Key Entities

- **Sesión de consulta**: cita en atención con su estado (`IN_PROGRESS` / `COMPLETED`), médico responsable, paciente sintético y motivo; determina si la consulta es operable y si puede finalizarse.
- **Mensaje de conversación**: elemento del panel con origen (Médico, Conversación, DoctorIA), texto, marca de tiempo y, para DoctorIA, condición de asistido por IA; se conserva en sesión y se limpia al guardar/finalizar.
- **Transcripción**: concatenación del texto de la conversación (sin avisos de DoctorIA) que se envía al análisis y se conserva como texto original de la nota.
- **Propuesta de historia clínica**: resultado del análisis con las 5 secciones, medicamentos validados literalmente, contenido no clasificado y alertas de fidelidad; editable antes de guardar.
- **Nota clínica y medicamentos**: registro guardado en estado `REVIEWED` (confirmación posterior con CIE-11) con `originalText` inmutable y prescripciones asociadas.
- **Registro de auditoría**: traza de operaciones (análisis, guardado, cambios de estado de cita) sin contenido clínico.
- **Consentimiento y aviso de privacidad**: constancia de aceptación previa al dictado y aviso visible sobre el procesamiento de voz y transcripción.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El texto provisional de la voz aparece en el panel en menos de 1 segundo tras empezar a hablar y cada frase confirmada se agrega en menos de 1,5 segundos después de finalizar la frase (en Chrome/Edge con red estable).
- **SC-002**: El médico puede iniciar, pausar, reanudar y cambiar de vista sin perder ni duplicar frases de la transcripción en el 100 % de las pruebas de humo del flujo de consulta.
- **SC-003**: Tras pulsar **Armar historia clínica**, el borrador está listo para revisar en menos de 15 segundos en el 95 % de las solicitudes, con corte máximo de 25 segundos.
- **SC-004**: El 100 % de las notas guardadas desde la revisión conservan la transcripción íntegra como texto original y quedan en estado `REVIEWED` sin pasar automáticamente a confirmado.
- **SC-005**: El 100 % de los medicamentos guardados desde el conversatorio existen literalmente en la conversación; las propuestas no sustentadas se descartan antes de guardar.
- **SC-006**: Ninguna operación de IA escribe o modifica la historia clínica sin confirmación explícita del médico (0 hallazgos en revisión de flujo y auditoría).
- **SC-007**: El 100 % de los casos de fallo de IA (sin clave, error de red, 429/5xx, timeout, JSON inválido) permiten al médico completar y guardar la nota manualmente sin perder la conversación.
- **SC-008**: En todos los escenarios de navegador sin soporte, permiso denegado o error del servicio de voz, el médico recibe un mensaje claro con la alternativa (Chrome/Edge o modo texto) y puede continuar en modo texto.
- **SC-009**: El 100 % de los registros de auditoría de la consulta contienen acción, actor, estado y metadatos, y 0 registros contienen texto clínico, transcripciones o audio.
- **SC-010**: El costo de las funciones de IA del conversatorio permanece en $0 mensuales con el plan gratuito configurado (`openrouter/free`), sin llamadas a proveedores de voz externos.
- **SC-011**: Una conversación en curso sobrevive a recargar la página y a salir y volver a la cita desde la agenda mientras la pestaña siga abierta, y se descarta al guardar la nota o finalizar la cita en el 100 % de los casos probados.

---

## Assumptions

- El médico usa un navegador basado en Chromium (Chrome o Edge) con permiso de micrófono y acceso al servicio de voz del navegador; el dictado depende de ese servicio (limitación conocida documentada como VOZ-01).
- La síntesis de voz se realiza con la capacidad del navegador, sin proveedor de voz externo ni costo adicional; su ausencia degrada a respuesta solo texto.
- El transporte de IA es OpenRouter con el plan gratuito `openrouter/free` ($0), configurado también para la tarea de voz (`AI_MODEL_VOICE=openrouter/free`); no se usa OpenJarvis ni modelos locales en esta fase.
- Las tareas de IA conservan sus perfiles actuales (voz 6 s sin reintentos; copiloto 18 s y notas 25 s con 1 reintento y modelos gratuitos de respaldo).
- El repositorio mantiene la arquitectura existente de la consulta (página de consulta, chat, revisión, guardado con `originalText` inmutable y auditoría sin contenido clínico).
- La identificación de quién habla (médico/paciente) en la transcripción automática queda fuera de esta versión; las frases transcritas se muestran como "Conversación" y lo que el médico escribe se etiqueta como "Médico".
- La comodidad de no oír respuestas de DoctorIA no requiere consentimiento adicional; el médico puede desactivar la voz de respuesta.
- Solo se trabaja con pacientes sintéticos (`PAC-NNN`) en desarrollo/demostración; en producción con datos reales se aplican cifrado y las obligaciones de protección de datos de P5.
