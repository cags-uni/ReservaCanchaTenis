# Requirements Document

## Introduction

Sistema web progresivo (PWA) para el Club de Tenis Leoncio Prado que permite gestionar reservas de 2 canchas de tenis. La aplicación incluye un calendario público de disponibilidad, reserva de uno o varios bloques en una sola solicitud, confirmación de la solicitud por el administrador, pago posterior mediante comprobantes que el cliente sube, panel administrativo (calendario, reservas por confirmar, pagos, auditoría, configuración) y mensajes de WhatsApp preparados para enviar manualmente. El frontend utiliza Vite + React + TypeScript + Tailwind CSS con capacidades PWA mediante Serwist y se despliega en Vercel. El backend utiliza Supabase como base de datos PostgreSQL, sistema de autenticación y almacenamiento de archivos.

## Glossary

- **Sistema**: PWA de Reservas de Canchas de Tenis
- **Cancha**: Instalación deportiva de tenis identificada por nombre único (Cancha 1, Cancha 2)
- **Bloque**: Período de una hora dentro del horario de atención para una cancha específica
- **Reserva**: Registro de asignación de un bloque a un cliente con datos de contacto. Una solicitud del cliente puede crear varias reservas (una por bloque)
- **Solicitud**: Conjunto de reservas pedidas por un mismo cliente que esperan la confirmación del administrador
- **Estado de Reserva**: Condición registrada de una reserva (pendiente confirmación, confirmada, rechazada, pagada)
- **Estado Mostrado**: Estado único con el que el administrador ve una reserva en el calendario y en sus filtros (pendiente, confirmado, pagado, rechazado, bloqueado, completado). Se deriva de la reserva; ver Requisito 3
- **Estado de Pago**: Condición del proceso de pago (pendiente, comprobante recibido, pagado, rechazado)
- **Tarifa**: Precio por hora aplicable según rango de horario configurado
- **Usuario**: Persona con cuenta en el sistema (rol: cliente o administrador)
- **Cliente**: Usuario que realiza reservas sin acceso administrativo
- **Administrador**: Usuario con permisos de gestión total del sistema
- **Comprobante**: Imagen del pago (Yape, Plin, transferencia) que sube el cliente. Un comprobante puede cubrir varias reservas
- **Bloqueo**: Horario que el administrador deja no reservable; se guarda como una reserva con motivo de bloqueo y precio 0
- **Serwist**: Biblioteca para conversión de PWA con service worker
- **RLS**: Row Level Security - políticas de seguridad a nivel de fila en Supabase

## Requirements

### Requisito 1: Horario de Operación del Sistema

**User Story:** Como sistema, necesito operar dentro del horario de atención establecido para que las reservas solo se puedan realizar dentro de los límites definidos.

#### Criterios de Aceptación

1. WHEN una solicitud de reserva se recibe para un bloque cuya hora de inicio está fuera del rango 07:00-21:00 (bloques de 07:00-08:00 a 21:00-22:00), THE Sistema SHALL rechazar la reserva con mensaje de error indicando el horario válido.
2. WHEN una solicitud de reserva se recibe para un bloque dentro del horario de atención, THE Sistema SHALL permitir el procesamiento de la reserva.
3. THE Sistema SHALL restringir la hora de inicio en base de datos (`start_hour` entre 7 y 21).
4. WHEN el horario de atención cambia, THE Administrador SHALL poder configurar los límites mediante variables de entorno HORA_APERTURA y HORA_CIERRE.

#### Notas de Implementación

Los bloques disponibles son de una hora desde la hora de apertura hasta una hora antes del cierre. Para horario 07:00-22:00, los bloques disponibles son: 07:00-08:00, 08:00-09:00, ..., 21:00-22:00 (15 bloques por cancha y día).

---

### Requisito 2: Gestión de Canchas

**User Story:** Como club, necesito gestionar múltiples canchas para que los clientes puedan reservar la instalación que prefieran.

#### Criterios de Aceptación

1. THE Sistema SHALL incluir exactamente dos canchas identificadas como "Cancha 1" y "Cancha 2".
2. WHEN una reserva se crea, THE Usuario SHALL seleccionar una de las canchas disponibles.
3. THE Sistema SHALL mostrar disponibilidad independiente para cada cancha.
4. WHEN una reserva se confirma para una cancha, THE Sistema SHALL marcar ese bloque como no disponible solo para esa cancha.

#### Notas de Implementación

Las canchas se configuran en la tabla `courts` y no son eliminables lógica ni físicamente para mantener integridad de histórico.

---

### Requisito 3: Estados de Bloques de Reserva

**User Story:** Como sistema, necesito reflejar el estado actual de cada bloque de reserva para que los usuarios conozcan la disponibilidad y condición de las reservas existentes.

#### Criterios de Aceptación

1. WHEN un bloque no tiene reserva activa, THE Sistema SHALL mostrar estado "disponible".
2. WHEN una reserva está pendiente de confirmación, THE Sistema SHALL mostrar estado "pendiente".
3. WHEN una reserva está confirmada y su pago no está confirmado, THE Sistema SHALL mostrar estado "confirmado".
4. WHEN el pago de una reserva confirmada está confirmado, THE Sistema SHALL mostrar estado "pagado".
5. WHEN un administrador bloquea un horario, THE Sistema SHALL mostrar estado "bloqueado" con el motivo visible.
6. WHEN una reserva fue rechazada o cancelada, THE Sistema SHALL mostrar estado "rechazado" y liberar el bloque.
7. WHEN una reserva confirmada o pagada ya terminó (fecha y hora de fin pasadas, en America/Lima), THE Sistema SHALL mostrar estado "completado".
8. THE Sistema SHALL asignar a cada reserva exactamente un Estado Mostrado, con esta precedencia: bloqueado, rechazado, pendiente, completado, pagado, confirmado.
9. THE Sistema SHALL considerar bloqueo solo a la reserva con motivo de bloqueo cuyo estado no sea "rechazado", porque un pago rechazado también guarda su motivo en esa columna.
10. WHEN el sistema valida disponibilidad de un bloque, THE Sistema SHALL considerar ocupado todo bloque con una reserva que no esté rechazada, y "disponible" como único estado que admite nuevas reservas.

#### Notas de Implementación

El Estado Mostrado se calcula en el frontend (`getDisplayStatus` en `AdminCalendar`) a partir de `status`, `payment_status`, `block_reason`, fecha y hora. La unicidad de bloques ocupados la garantiza el índice único parcial `unique_active_reservation` (cancha, fecha, hora, donde `status <> 'rejected'`).

---

### Requisito 4: Visualización del Calendario de Reservas

**User Story:** Como cliente, quiero ver un calendario con la disponibilidad de ambas canchas para planificar mi reserva.

#### Criterios de Aceptación

1. THE Sistema SHALL mostrar el calendario de reservas como página de inicio (`/`), accesible sin iniciar sesión.
2. THE Sistema SHALL mostrar las dos canchas con sus bloques de una hora, indicados como rango (por ejemplo "2:00 - 3:00 PM"), para la fecha seleccionada.
3. WHEN el usuario cambia de fecha o abre el selector de mes, THE Sistema SHALL cargar los bloques disponibles y ocupados de ambas canchas.
4. THE Sistema SHALL permitir filtrar por cancha (todas, Cancha 1, Cancha 2).
5. THE Sistema SHALL usar código de colores para indicar estados: disponible, reservado, bloqueado, con el motivo visible en los bloqueados.
6. WHEN el cliente selecciona uno o más bloques disponibles, THE Sistema SHALL permitir avanzar al resumen de la reserva.
7. WHERE el usuario ha iniciado sesión, THE Sistema SHALL mostrar un acceso directo a "Mis reservas".
8. THE Sistema SHALL consultar la ocupación mediante la función `get_occupied_slots`, que no expone datos personales de otros clientes.

#### Notas de Implementación

La selección de bloques se conserva entre fechas y canchas (`useBookingSelection`) hasta confirmar o limpiar.

---

### Requisito 5: Creación de Reservas por Clientes

**User Story:** Como cliente, quiero reservar una o varias horas seleccionando fecha, cancha y hora, y confirmando mis datos, para agendar mis partidos en una sola solicitud.

#### Criterios de Aceptación

1. WHEN el cliente avanza con su selección, THE Sistema SHALL mostrar la pantalla de resumen con cada bloque elegido (cancha, fecha, rango de hora, precio) y el total.
2. THE Sistema SHALL solicitar nombre completo y número de WhatsApp con selector de código de país (Perú por defecto). El correo electrónico no se solicita en la reserva.
3. THE Sistema SHALL cargar por defecto el nombre y el número de WhatsApp registrados del usuario: los del perfil del usuario (`profiles`), donde el teléfono queda guardado desde el registro.
4. THE Sistema SHALL validar el número: 9 dígitos que empiecen con 9 para Perú; entre 6 y 14 dígitos para otros países; y guardarlo en formato internacional (por ejemplo "+51987654321").
5. WHEN el cliente confirma, THE Sistema SHALL crear una reserva en estado "pendiente de confirmación" por cada bloque, con fecha, hora, cancha y datos del cliente.
6. THE Sistema SHALL requerir sesión iniciada para la pantalla de resumen y llevar al usuario a iniciar sesión si no la tiene, conservando su selección de bloques durante la sesión del navegador.
7. IF algún bloque ya fue ocupado por otra persona, THE Sistema SHALL informar qué bloques no se pudieron reservar.
8. THE Sistema SHALL calcular el precio según la tarifa configurada para el rango de horario de cada bloque.
9. WHEN las reservas se crean, THE Sistema SHALL reflejarlas en los indicadores numéricos del panel de administración.

#### Notas de Implementación

No hay límite de bloques por solicitud. Cada bloque se gestiona independientemente, pero el administrador las ve agrupadas por cliente (Requisito 10).

---

### Requisito 6: Instrucciones de Pago para Clientes

**User Story:** Como cliente, quiero recibir instrucciones claras sobre cómo pagar mi reserva una vez confirmada para completar el proceso correctamente.

#### Criterios de Aceptación

1. WHILE el cliente tenga reservas confirmadas que aún necesitan comprobante (sin pago, o con el comprobante rechazado), THE Sistema SHALL mostrar en "Mis reservas" el bloque "Cómo pagar" con el monto total a pagar y cuántas reservas cubre.
2. THE Sistema SHALL mostrar en ese bloque solo los medios de pago que el club configuró: Yape (número y código QR), Plin (número) y transferencia bancaria (banco, cuenta y CCI), con un botón para copiar cada número.
3. IF el club no configuró ningún medio de pago, THE Sistema SHALL indicarlo y ofrecer escribirle por WhatsApp.
4. THE Sistema SHALL incluir un enlace de WhatsApp al club para consultas sobre el pago, cuando el número del club es válido.
5. WHEN el administrador cambia los datos de pago, THE Sistema SHALL mostrar los datos nuevos la próxima vez que el cliente abra "Mis reservas".
6. THE Sistema SHALL NOT mostrar el bloque para reservas cuyo comprobante está en revisión, ya pagadas o canceladas.
7. THE Sistema SHALL permitir leer las cuentas de pago solo a usuarios con sesión iniciada; los visitantes no las ven.

#### Notas de Implementación

Los datos se leen de la tabla `settings` (claves yape_number, plin_number, yape_qr_url, bank_name, bank_account_number, bank_cci y whatsapp_number) con el hook `usePaymentInfo`, que solo consulta mientras haya algo por pagar. La política "Signed-in users can read payment info" (migración 12) deja leer esas claves de pago a los usuarios con sesión; la política "Public can read club contact info" expone solo los datos de contacto del club al público.

---

### Requisito 7: Envío de Comprobantes de Pago

**User Story:** Como cliente, quiero subir uno o varios comprobantes de pago e indicar a qué reservas corresponden, para que el administrador verifique y confirme mi pago.

#### Criterios de Aceptación

1. WHEN el cliente desea enviar un comprobante, THE Sistema SHALL permitir cargar una imagen (JPG, PNG, WEBP) y elegir una o varias de sus reservas confirmadas y no pagadas.
2. WHEN el cliente carga un archivo, THE Sistema SHALL validar que el tipo sea imagen y que el tamaño sea menor a 5 MB.
3. WHEN la validación falla, THE Sistema SHALL mostrar mensaje de error indicando el problema.
4. WHEN la validación pasa, THE Sistema SHALL guardar el archivo en el bucket privado `comprobantes` (carpeta del usuario) y registrarlo con la función `register_payment_voucher`, que cambia el estado de pago de las reservas indicadas a "comprobante recibido".
5. THE Sistema SHALL permitir varios comprobantes por reserva, y un mismo comprobante para varias reservas.
6. THE Sistema SHALL aceptar comprobantes solo para reservas propias, confirmadas por el administrador y con pago pendiente, comprobante recibido o rechazado.
7. WHEN el comprobante se registra, THE Sistema SHALL reflejarlo en los indicadores del administrador y registrar "VOUCHER_UPLOADED" en el log de auditoría.
8. WHEN el administrador rechaza un comprobante con motivo, THE Sistema SHALL permitir al cliente subir otro y mostrarle el motivo.

#### Notas de Implementación

Tablas `payment_vouchers` y `payment_voucher_reservations`. El administrador ve las imágenes mediante URLs firmadas. Los clientes ya no pueden actualizar sus reservas directamente; la política de UPDATE fue eliminada. En la interfaz se usa siempre la palabra "comprobante".

---

### Requisito 8: Consulta de Reservas por Clientes

**User Story:** Como cliente, quiero ver y gestionar mis reservas pasadas y futuras para mantener un registro de mis reservaciones.

#### Criterios de Aceptación

1. WHEN el cliente autenticado accede a "Mis reservas", THE Sistema SHALL mostrar la lista de sus reservas.
2. THE Sistema SHALL separar visualmente reservas futuras (pendientes y confirmadas) de reservas pasadas (completadas, rechazadas, canceladas).
3. THE Sistema SHALL mostrar para cada reserva: fecha, rango de hora, cancha, estado de reserva, estado de pago, motivo de rechazo si lo hay y acciones disponibles según estado.
4. WHEN una reserva está confirmada y sin pago, THE Sistema SHALL ofrecer subir comprobante (Requisito 7).
5. THE Sistema SHALL NOT permitir al cliente cancelar por sí mismo. En cada reserva que aún no empezó y no está cancelada (pagada o no), THE Sistema SHALL ofrecer un ícono de WhatsApp que abre un chat con el club con un mensaje que incluye cancha, fecha, hora, monto y estado de la reserva; el administrador decide y la cancela desde el Calendario (Requisito 14). No se ofrece en reservas pasadas, ya empezadas o canceladas.
6. WHEN el cliente no tiene reservas, THE Sistema SHALL mostrar mensaje indicando la ausencia de reservas con opción de crear una.

---

### Requisito 9: Panel de Administración - Calendario Consolidado

**User Story:** Como administrador, quiero ver ambas canchas con todos sus estados en un calendario unificado para gestionar eficientemente las reservas.

#### Criterios de Aceptación

1. WHEN el administrador accede al calendario del panel, THE Sistema SHALL mostrar un calendario mensual con las reservas de ambas canchas y un detalle del día seleccionado con todos los bloques de 07:00 a 22:00.
2. THE Sistema SHALL colorear cada reserva según su Estado Mostrado (Requisito 3), con los completados en gris.
3. THE Sistema SHALL mostrar el rango de hora de cada reserva (por ejemplo "10:00 - 11:00 AM"), tanto en el calendario como en el detalle del día, no solo la hora de inicio.
4. THE Sistema SHALL ordenar las reservas por hora y, dentro de la misma hora, por cancha (Cancha 1 antes que Cancha 2), tanto en el calendario como en el detalle del día.
5. THE Sistema SHALL permitir filtrar por cancha y por Estado Mostrado (todos, pendiente, confirmado, pagado, rechazado, bloqueado, completado); el filtro SHALL aplicar al calendario y al detalle del día, y cada reserva SHALL aparecer en un solo estado.
6. WHEN el administrador selecciona una reserva, THE Sistema SHALL mostrar modal con detalles completos, con "Motivo del bloqueo" o "Motivo del rechazo" según corresponda.
7. WHEN el administrador hace clic en un bloque libre del detalle, THE Sistema SHALL ofrecer bloquearlo.
8. THE Sistema SHALL mostrar un máximo de tres reservas por día en el calendario e indicar cuántas más hay.

---

### Requisito 10: Gestión de Reservas por Confirmar

**User Story:** Como administrador, quiero revisar y responder las solicitudes de reserva pendientes agrupadas por cliente para confirmarlas o rechazarlas según disponibilidad y políticas.

#### Criterios de Aceptación

1. WHEN existen reservas pendientes de confirmación, THE Sistema SHALL mostrar indicador numérico en el menú y en el tablero del panel de administración, calculados con la misma regla que la lista.
2. THE Sistema SHALL titular la pantalla "Reservas por Confirmar" y listar las solicitudes agrupadas por cliente, con datos del cliente, cancha, fecha, rango de hora y precio de cada bloque, y el total del cliente.
3. THE Sistema SHALL excluir de la lista los horarios bloqueados.
4. THE Sistema SHALL mostrar solicitudes de todas las fechas por defecto y permitir filtrar por fecha y por nombre o teléfono.
5. WHEN el administrador confirma una solicitud (un bloque o todos los de un cliente), THE Sistema SHALL cambiar el estado a "confirmado" solo si la solicitud sigue pendiente, y registrar el administrador que confirmó.
6. IF la solicitud ya fue atendida o cancelada, THE Sistema SHALL informarlo ("Esta solicitud ya fue atendida o cancelada.") y no modificarla.
7. WHEN el administrador rechaza (un bloque o todos los de un cliente), THE Sistema SHALL solicitar un motivo, cambiar el estado a "rechazado" con timestamp y usuario, y liberar el bloque.
8. WHEN se confirman varias solicitudes y alguna falla, THE Sistema SHALL informar cuántas fallaron y por qué.
9. WHEN el administrador confirma una solicitud, THE Sistema SHALL mantenerla en la tarjeta del cliente, en un recuadro de "reservas confirmadas", aunque ya no esté pendiente, hasta que el administrador pulse "Mensaje Enviado"; el recuadro SHALL seguir ahí al recargar la página o abrirla desde otro dispositivo.
10. WHERE el cliente tiene al menos una reserva confirmada sin avisar en esa tarjeta, THE Sistema SHALL mostrar un botón de WhatsApp cuyo mensaje incluya los datos de todas ellas, sin importar si se confirmaron una por una o todas a la vez, y SHALL NOT incluir las que siguen pendientes ni las que fallaron.
11. WHEN el administrador abre WhatsApp, THE Sistema SHALL mantener las reservas en el recuadro, para que pueda volver a enviar el mensaje si no salió.
12. WHEN el administrador pulsa "Mensaje Enviado", THE Sistema SHALL guardar la fecha del aviso (`confirmation_notified_at`) en las reservas confirmadas de ese cliente y quitarlas del recuadro; y IF no se puede guardar, SHALL informarlo y conservarlas.
13. THE Sistema SHALL considerar ya avisadas las reservas que crea el administrador de forma directa.

#### Notas de Implementación

El log de auditoría se almacena en tabla `reservation_audit_log`. La lista de avisos pendientes sale de una sola consulta: solicitudes pendientes más reservas confirmadas con `confirmation_notified_at` vacío.

---

### Requisito 11: Mensajes de WhatsApp para el Cliente

**User Story:** Como administrador, quiero abrir WhatsApp con mensajes ya redactados para comunicarme con el cliente en cada etapa de su reserva y de su pago.

#### Criterios de Aceptación

1. THE Sistema SHALL generar enlaces `https://web.whatsapp.com/send?phone=NUMERO&text=MENSAJE` en computadora y `https://api.whatsapp.com/send?phone=NUMERO&text=MENSAJE` en celular (que conservan los emojis) con el número en formato internacional (código de país incluido; los números peruanos de 9 dígitos sin código se completan con 51) y el mensaje codificado.
2. THE Sistema SHALL mostrar el botón de WhatsApp solo si el número es válido (10 a 15 dígitos con código de país).
3. WHEN el administrador usa el botón de "Reservas por Confirmar", THE Sistema SHALL abrir un mensaje con la plantilla "¡Hola {nombre}! 🎾 Te escribimos del Club de Tenis Leoncio Prado. Tu reserva está confirmada:" (o "Tus reservas están confirmadas:" si son varias), seguida de un bloque por reserva con cancha (🏟️), fecha (📅) y rango de hora (🕐), y cerrando con "¡Disfruta del tenis!".
4. WHEN el administrador confirma el pago de una o varias reservas de un cliente en Pagos, THE Sistema SHALL mostrar un solo botón por cliente con el mensaje "¡Hola {nombre}! 🎾 Te escribimos del Club de Tenis Leoncio Prado. ¡Gracias por tu pago!", y mantenerlo hasta que el administrador pulse "Mensaje Enviado" (se guarda en `payment_notified_at`), aunque recargue la página, cambie el rango de fechas o use otro dispositivo.
5. THE Sistema SHALL ofrecer en Pagos la opción "Escribir al cliente", con tipos de mensaje "Recordatorio: aún no ha pagado", "Pago rechazado", "Falta parte del pago" y "Mensaje propio"; texto editable; selección de las reservas del cliente que se incluyen (con cancha, fecha, rango de hora y monto); y vista previa del mensaje exacto.
6. THE Sistema SHALL usar el texto de la plantilla seleccionada como punto de partida y sugerir la plantilla según el estado de pago de la reserva desde la que se abrió.
7. THE Sistema SHALL abrir WhatsApp sin enviar nada por sí mismo: el administrador revisa y envía el mensaje.

#### Notas de Implementación

Funciones en `src/lib/whatsappUtils.ts`: `createConfirmedReservationsMessage`, `createPaymentThanksMessage`, `createPaymentFollowUpMessage` y `FOLLOW_UP_TEMPLATES`. El envío automático por WhatsApp Business Cloud API (Meta) se evaluó y queda fuera de alcance: requiere negocio verificado, plantillas aprobadas, costo por mensaje y una función de servidor.

---

### Requisito 12: Creación Directa de Reservas por Administrador

**User Story:** Como administrador, quiero poder crear reservas directamente desde el calendario para atender solicitudes especiales o reservas telefónicas.

#### Criterios de Aceptación

1. WHEN el administrador selecciona un bloque disponible en el calendario, THE Sistema SHALL mostrar opción de "Crear Reserva Directa".
2. WHEN se selecciona crear reserva directa, THE Sistema SHALL mostrar formulario con campos: nombre, WhatsApp con código de país, fecha, hora, cancha y precio editable. El correo electrónico no se solicita.
3. THE Sistema SHALL mostrar los bloques ocupados o bloqueados de la cancha y fecha elegidas como no disponibles.
4. WHEN el administrador envía el formulario, THE Sistema SHALL crear la reserva directamente en estado "confirmado".
5. THE Sistema SHALL registrar en audit log el ID del administrador que creó la reserva y el método (creación directa).

---

### Requisito 13: Bloqueo de Horarios por Administrador

**User Story:** Como administrador, quiero bloquear horarios específicos para eventos o mantenimiento para que no se puedan reservar.

#### Criterios de Aceptación

1. WHEN el administrador elige "Bloquear horario", THE Sistema SHALL solicitar cancha (una o ambas), fecha, horas y motivo obligatorio, y permitir repetirlo: una vez, diario, semanal o hasta una fecha.
2. THE Sistema SHALL validar el formulario antes de enviarlo y conservar lo ingresado si la operación falla.
3. THE Sistema SHALL omitir los bloques que ya tienen una reserva activa, bloquear solo los libres e informar si todos los seleccionados estaban ocupados.
4. WHEN el bloqueo se crea, THE Sistema SHALL guardarlo como reserva "confirmada" con precio 0 y el motivo en `block_reason`, mostrarlo como "bloqueado" con el motivo visible para todos los usuarios y excluirlo de las listas de pagos y de reservas por confirmar.
5. THE Sistema SHALL registrar en audit log el ID del administrador, fecha/hora y motivo del bloqueo.
6. WHEN el administrador selecciona un bloque bloqueado, THE Sistema SHALL permitir desbloquear con confirmación.

---

### Requisito 14: Cancelación de Reservas con Motivo

**User Story:** Como administrador y como cliente, quiero poder cancelar reservas indicando el motivo para mantener trazabilidad de cancelaciones.

#### Criterios de Aceptación

1. WHEN el administrador abre en el calendario una reserva pendiente, THE Sistema SHALL mostrar las opciones Cancelar y Confirmar; y WHEN abre una reserva confirmada o pagada que aún no terminó, THE Sistema SHALL mostrar la opción Cancelar. THE Sistema SHALL NOT ofrecer cancelar un bloqueo (se desbloquea), una reserva ya rechazada ni una confirmada que ya terminó.
2. WHEN se solicita cancelación, THE Sistema SHALL requerir ingreso de motivo que será obligatorio.
3. WHEN se confirma la cancelación, THE Sistema SHALL cambiar estado a "rechazado" y almacenar el motivo.
4. THE Sistema SHALL registrar en audit log el ID del usuario que canceló, timestamp y motivo.
5. WHEN una reserva se cancela, THE Sistema SHALL liberar el bloque haciéndolo disponible nuevamente.
6. IF la reserva que se cancela ya tiene el pago confirmado, THE Sistema SHALL advertir que la aplicación no devuelve dinero y que la devolución se coordina con el cliente.
7. IF la reserva ya fue cancelada o ya no se puede cancelar, THE Sistema SHALL informarlo y no modificarla.
8. THE Sistema SHALL permitir al cliente solicitar la cancelación de sus reservas por WhatsApp (Requisito 8); la cancelación la registra el administrador con las reglas de motivo y liberación de este requisito, y el motivo lo ve el cliente en "Mis reservas".
9. THE Sistema SHALL mantener en Pagos como "Reserva cancelada", sin acciones, la reserva cancelada con pago confirmado.

---

### Requisito 15: Gestión de Pagos

**User Story:** Como administrador, quiero revisar los comprobantes y gestionar el estado de pago de cada reserva para mantener control financiero del club.

#### Criterios de Aceptación

1. THE Sistema SHALL listar en "Gestión de Pagos" las reservas que el administrador ya confirmó (no las pendientes de confirmación), con cliente, cancha, fecha, rango de hora (por ejemplo "10:00 – 11:00"), monto, estado, método y comprobantes.
2. THE Sistema SHALL excluir de Pagos los horarios bloqueados, porque no generan pago; las reservas con pago rechazado SHALL seguir apareciendo aunque guarden su motivo en `block_reason`.
3. THE Sistema SHALL listar por defecto las reservas desde 30 días atrás hasta 60 días adelante, y contar siempre los comprobantes pendientes de revisión sin importar su fecha, de modo que el número de "Comprobantes por revisar" coincida con el indicador del menú. La tabla SHALL listar solo las reservas dentro del rango de fechas; si hay comprobantes por revisar fuera de él, SHALL avisarlo y ofrecer ampliar el rango.
4. THE Sistema SHALL permitir filtrar por texto (cliente, teléfono o ID), estado de pago y rango de fechas (cada fecha puede quedar vacía, sin límite), y restablecer todos los filtros a sus valores por defecto con un botón. Los filtros SHALL seguir visibles mientras se recargan los resultados.
5. THE Sistema SHALL permitir las transiciones: pendiente → "marcar recibido" → comprobante recibido → confirmar (pagado) o rechazar el comprobante con motivo; y rechazar con motivo una reserva sin pago.
6. WHEN el administrador rechaza un comprobante, THE Sistema SHALL permitir al cliente subir otro (Requisito 7).
7. WHEN el estado de pago cambia, THE Sistema SHALL registrar cada cambio en audit log con usuario, timestamp, estado anterior, estado nuevo y motivo si aplica.
8. THE Sistema SHALL mostrar una reserva cancelada como "Reserva cancelada", sin acciones de pago.
9. WHEN el administrador confirma pagos, THE Sistema SHALL mostrar el panel "Pagos confirmados" con una fila por cliente y un único botón de WhatsApp de agradecimiento, que permanece hasta pulsar "Mensaje Enviado" (Requisito 11).
10. THE Sistema SHALL ofrecer "Escribir al cliente" en cada reserva (Requisito 11).
11. WHERE el ancho de pantalla es menor a 768 px, THE Sistema SHALL mostrar cada pago como una tarjeta (cliente, estado, cancha, fecha, rango de hora, monto, comprobante y botones) sin necesidad de desplazarse horizontalmente; en pantallas anchas SHALL mostrar la tabla.
12. THE Sistema SHALL permitir exportar a CSV los pagos filtrados, con la hora como rango ("12:00 - 13:00").

#### Notas de Implementación

El estado de pago es independiente del estado de reserva. Una reserva puede estar "confirmada" con pago "pendiente" o "pagada". Un pago rechazado guarda su motivo en `block_reason` (limitación conocida; ver diseño). La aplicación no maneja reembolsos: el valor `refunded` solo permanece en el tipo de la base de datos.

---

### Requisito 16: Sistema de Logs de Auditoría

**User Story:** Como administrador, quiero un registro completo de quién hizo cada cambio y cuándo para mantener trazabilidad y seguridad.

#### Criterios de Aceptación

1. THE Sistema SHALL registrar cada operación crítica en tabla `reservation_audit_log` incluyendo: tipo de operación, ID de reserva afectada, ID del usuario que realizó el cambio, timestamp, datos anteriores y nuevos.
2. WHEN una reserva se crea, THE Sistema SHALL registrar "CREATED" con datos iniciales.
3. WHEN estado de reserva cambia, THE Sistema SHALL registrar "STATUS_CHANGED" con estado anterior y nuevo.
4. WHEN estado de pago cambia, THE Sistema SHALL registrar "PAYMENT_STATUS_CHANGED" con ambos estados.
5. WHEN bloqueos o cancelaciones ocurren, THE Sistema SHALL registrar la operación con el motivo.
6. THE Sistema SHALL permitir al administrador consultar el historial de una reserva específica.

---

### Requisito 17: Configuración de Tarifas por Rangos

**User Story:** Como administrador, quiero configurar diferentes precios según el horario para ofrecer tarifas diferenciadas.

#### Criterios de Aceptación

1. WHEN el administrador abre la pestaña "Tarifas" de Configuración, THE Sistema SHALL mostrar la lista de rangos horarios configurados, ordenados por hora de inicio.
2. THE Sistema SHALL permitir crear nuevos rangos con campos: hora inicio, hora fin, precio por hora.
3. WHEN se crea un rango, THE Sistema SHALL validar que no exista superposición con rangos existentes activos.
4. IF se detecta superposición, THE Sistema SHALL rechazar la operación y notificar al administrador.
5. THE Sistema SHALL permitir activar/desactivar rangos sin eliminarlos.
6. WHEN el horario de reserva se determina, THE Sistema SHALL buscar el rango aplicable según la hora y usar su precio.

#### Notas de Implementación

Los rangos pueden ser: 07:00-12:00 precio regular, 12:00-17:00 precio medio, 17:00-22:00 precio premium. La tarifa es la misma para las dos canchas: la tabla `fare_ranges` no distingue cancha. La pantalla permite crear, editar y eliminar rangos; el criterio 5 (activar o desactivar sin eliminar) aún no tiene control en la pantalla.

---

### Requisito 18: Configuración de Datos de Contacto

**User Story:** Como administrador, quiero configurar los números de pago y contacto para que se muestren correctamente en la aplicación.

#### Criterios de Aceptación

1. WHEN el administrador abre la pestaña "Contacto" de Configuración, THE Sistema SHALL permitir editar: datos del club (dirección, teléfono, correo), cuentas de pago (Yape con su código QR, Plin y cuenta bancaria), redes sociales, número de WhatsApp del club y horarios de atención.
2. THE Sistema SHALL mostrar el nombre del club solo como información (Requisito 28).
3. THE Sistema SHALL permitir subir el código QR de Yape como imagen (JPG, PNG o WEBP de hasta 2 MB) al bucket público `public`, que solo un administrador puede modificar, y SHALL rechazar antes de subir un archivo de otro formato o de más de 2 MB, con un mensaje que lo explique.
4. WHEN el administrador guarda un QR nuevo, o quita el QR, THE Sistema SHALL borrar del bucket los archivos que quedaron reemplazados (el QR anterior y los subidos y descartados antes de guardar), sin tocar direcciones escritas a mano ni archivos fuera de su carpeta.
5. THE Sistema SHALL ofrecer una vista previa de cómo se ve la información del club.
6. WHEN los datos se guardan, THE Sistema SHALL reflejar de inmediato el WhatsApp, las redes y los horarios del club en la barra superior de la aplicación.
7. THE Sistema SHALL almacenar estos valores en la tabla `settings`, que solo un administrador puede modificar; los datos de contacto del club los puede leer el público, y las cuentas de pago solo los usuarios con sesión (Requisito 6).

#### Notas de Implementación

Los valores también pueden estar en variables de entorno para producción, con la base de datos como override. Pendiente: validar el formato de los números (9 dígitos para Perú); hoy se guardan como se escriben.

---

### Requisito 19: Autenticación y Roles de Usuario

**User Story:** Como sistema, necesito autenticar usuarios y asignar roles para proteger el acceso a funcionalidades administrativas.

#### Criterios de Aceptación

1. THE Sistema SHALL utilizar Supabase Auth para gestión de autenticación de usuarios, con sesión persistente.
2. THE Sistema SHALL incluir dos roles: "cliente" y "administrador".
3. WHEN un usuario se registra con nombre, correo, contraseña y, opcionalmente, WhatsApp, THE Sistema SHALL asignar rol "cliente" por defecto y guardar el teléfono indicado en su perfil (`profiles.phone`) al crearse la cuenta, siempre que tenga formato internacional.
4. THE Sistema SHALL permitir asignar rol "administrador" solo a usuarios existentes, y solo por un administrador desde la pantalla "Usuarios" (Requisito 30).
5. WHEN un usuario intenta acceder a funcionalidad administrativa, THE Sistema SHALL verificar rol y denegar acceso si no es administrador.
6. WHEN un administrador inicia sesión sin un destino específico, THE Sistema SHALL llevarlo al panel `/admin`; los clientes vuelven a donde estaban.
7. THE Sistema SHALL mostrar un menú de usuario (barra superior) con acceso a foto de perfil, edición de perfil, cambio de contraseña y cierre de sesión.

---

### Requisito 20: Políticas de Seguridad RLS

**User Story:** Como sistema, necesito proteger los datos a nivel de fila para que usuarios solo accedan a información autorizada.

#### Criterios de Aceptación

1. THE Sistema SHALL implementar Row Level Security en todas las tablas de datos.
2. WHEN un cliente consulta reservas, THE Sistema SHALL retornar solo las reservas donde el cliente sea el owner.
3. WHEN un administrador consulta reservas, THE Sistema SHALL retornar todas las reservas sin restricción.
4. WHEN se intenta modificar registro de otro cliente, THE Sistema SHALL denegar la operación.
5. THE Sistema SHALL proteger los comprobantes para que solo el dueño y los administradores puedan verlos o descargarlos.

---

### Requisito 21: PWA y Capacidades Offline

**User Story:** Como usuario, quiero poder instalar la aplicación en mi teléfono y usarla parcialmente sin conexión para mayor conveniencia.

#### Criterios de Aceptación

1. THE Sistema SHALL generar al compilar un manifiesto instalable (`manifest.webmanifest`) con el nombre del club, iconos, colores y accesos directos.
2. THE Sistema SHALL registrar service worker que almacena en caché los recursos estáticos del frontend.
3. WHEN el dispositivo está offline, THE Sistema SHALL mostrar versión en caché del frontend con aviso de conectividad limitada.
4. WHEN el dispositivo vuelve a estar online, THE Sistema SHALL sincronizar cambios pendientes si los hay.
5. THE Sistema SHALL usar Serwist para gestión del service worker con estrategia de caché preferentemente network-first.

#### Notas de Implementación

Las operaciones de reserva requieren conexión para escribir en Supabase.

---

### Requisito 22: Interfaz Responsiva

**User Story:** Como usuario, quiero que la aplicación se vea bien en mi teléfono para reservar cómodamente desde cualquier dispositivo.

#### Criterios de Aceptación

1. THE Sistema SHALL ser 100% responsivo en todos los tamaños de pantalla.
2. THE Sistema SHALL priorizar diseño para smartphones de 6 pulgadas (ancho típico 360-414px).
3. THE Sistema SHALL usar Tailwind CSS con configuración de breakpoints estándar.
4. WHEN se visualiza en desktop, THE Sistema SHALL centrar contenido con máximo ancho de 1200px.
5. THE Sistema SHALL usar fuente legible (tamaño mínimo 14px para texto regular) y contrastes accesibles.
6. WHERE una tabla del panel de administración no cabe en pantallas menores a 768 px (Gestión de Pagos), THE Sistema SHALL mostrar tarjetas en lugar de la tabla.

---

### Requisito 23: Localización y Zona Horaria

**User Story:** Como usuario, quiero ver fechas y horas en mi zona horaria para evitar confusiones con reservas.

#### Criterios de Aceptación

1. THE Sistema SHALL mostrar todas las fechas en formato DD/MM/AAAA.
2. THE Sistema SHALL mostrar todas las horas en formato 12 horas con indicador AM/PM.
3. THE Sistema SHALL usar zona horaria America/Lima por defecto.
4. THE Sistema SHALL configurar moment-timezone o equivalente para conversiones correctas.
5. WHEN se almacenan fechas en base de datos, THE Sistema SHALL usar UTC para consistencia.

---

### Requisito 24: Manejo de Estados de Carga y Errores

**User Story:** Como usuario, quiero recibir feedback claro sobre el estado de mis operaciones para evitar incertidumbre.

#### Criterios de Aceptación

1. WHEN una operación está en progreso, THE Sistema SHALL mostrar indicador visual de carga (spinner o skeleton); el tablero del administrador SHALL mostrar el esqueleto solo en la primera carga, no al refrescar.
2. WHEN una operación tiene éxito, THE Sistema SHALL mostrar mensaje de éxito con opción de continuar.
3. WHEN una operación falla, THE Sistema SHALL mostrar mensaje de error descriptivo en español sin exponer detalles técnicos.
4. WHEN no hay datos para mostrar (calendario vacío, sin reservas), THE Sistema SHALL mostrar estado vacío con mensaje amigable y acción sugerida.
5. THE Sistema SHALL mantener mensajes de error traducibles y consistentes.
6. WHEN la base de datos responde con un error de permisos o de sesión (códigos 42501, PGRST301, PGRST302, PGRST303), THE Sistema SHALL indicar que la sesión venció o no tiene permiso, e incluir el código en errores no reconocidos para facilitar el soporte.
7. THE Sistema SHALL distinguir los errores de red (por ejemplo "Load failed" o "Failed to fetch") de los errores de base de datos.
8. THE Sistema SHALL conservar `console.error` y `console.warn` en la versión de producción para diagnosticar problemas en dispositivos de los usuarios.

---

### Requisito 25: Protección de Datos Personales

**User Story:** Como sistema, necesito proteger la información personal de los clientes para cumplir con normativas de privacidad.

#### Criterios de Aceptación

1. THE Sistema SHALL almacenar hashes de números de WhatsApp cuando sea posible para verificación sin exponer número completo.
2. THE Sistema SHALL cifrar las rutas de los comprobantes en almacenamiento si Supabase no lo hace por defecto.
3. THE Sistema SHALL implementar políticas de retención para comprobantes (ej: eliminar después de 90 días de pagada la reserva).
4. WHEN un cliente solicita eliminación de datos, THE Sistema SHALL poder eliminar su información personal dejando solo registros anonimizados de reserva.

#### Notas de Implementación

La eliminación de datos debe cumplir con normativas de protección de datos aplicables en Perú.

---

### Requisito 26: Cuenta del Usuario

**User Story:** Como usuario, quiero administrar mi foto y mi contraseña para mantener mi cuenta segura y reconocible.

#### Criterios de Aceptación

1. THE Sistema SHALL permitir subir una foto de perfil (imagen de hasta 2 MB) guardada en el bucket `avatars`, y mostrar las iniciales cuando no hay foto.
2. THE Sistema SHALL ofrecer "Cambiar contraseña" en el menú de usuario y en el encabezado del panel de administración.
3. WHEN el usuario cambia su contraseña, THE Sistema SHALL pedir la contraseña actual, verificarla, exigir una nueva de al menos 6 caracteres, distinta de la actual y confirmada.
4. IF la contraseña actual es incorrecta, THE Sistema SHALL indicarlo en ese campo sin cambiar nada.
5. THE Sistema SHALL ofrecer "Editar perfil" en el menú de usuario y en el encabezado del panel de administración, en una sola ventana con nombre completo, número de WhatsApp y correo electrónico (la contraseña tiene su propia ventana).
6. THE Sistema SHALL empezar la ventana con los datos guardados del usuario y validar: nombre de al menos 3 y como máximo 100 caracteres; teléfono obligatorio con las mismas reglas del registro (9 dígitos que empiecen con 9 para Perú, 6 a 14 dígitos para otros países); correo con formato válido.
7. THE Sistema SHALL NOT permitir dejar vacío el número de WhatsApp.
8. WHEN el usuario cambia el nombre o el teléfono, THE Sistema SHALL guardarlos en su perfil (`profiles`), con el teléfono en formato internacional, sin tocar su rol; las reservas ya hechas conservan los datos con que se pidieron.
9. WHEN el usuario cambia el correo, THE Sistema SHALL pedir la contraseña actual, verificarla y solicitar a Supabase el envío de un enlace de confirmación al correo nuevo; el correo actual SHALL seguir vigente hasta que se confirme, y la ventana SHALL informarlo e indicar si hay un cambio pendiente.
10. IF el correo nuevo ya pertenece a otra cuenta, es igual al actual o se superó el límite de envíos, THE Sistema SHALL explicarlo en español junto al campo del correo.
11. IF el nombre y el teléfono se guardaron pero el cambio de correo falló, THE Sistema SHALL decir qué sí se guardó.
12. IF el usuario no cambió nada, THE Sistema SHALL decírselo sin enviar nada al servidor.

---

### Requisito 27: Recuperación de Contraseña

**User Story:** Como usuario que olvidó su contraseña, quiero recibir un enlace por correo para elegir una nueva y volver a ingresar.

#### Criterios de Aceptación

1. THE Sistema SHALL mostrar en el inicio de sesión el enlace "¿Olvidaste tu contraseña?" hacia `/recuperar-contrasena`.
2. WHEN el usuario ingresa su correo, THE Sistema SHALL solicitar a Supabase el envío del enlace de recuperación, con destino `/restablecer-contrasena` del mismo sitio.
3. THE Sistema SHALL responder siempre que "si el correo tiene una cuenta, se envió un enlace", sin revelar si la cuenta existe.
4. THE Sistema SHALL impedir reenviar el correo durante 60 segundos y traducir el error de límite de envíos.
5. WHEN el usuario abre el enlace del correo, THE Sistema SHALL activar el modo de recuperación y mostrar el formulario de nueva contraseña (mínimo 6 caracteres y confirmación).
6. IF el usuario abre `/restablecer-contrasena` sin el enlace (o el enlace venció o ya se usó), THE Sistema SHALL mostrar "Enlace no válido" con opción de pedir uno nuevo, y SHALL NOT permitir cambiar la contraseña sin conocer la actual.
7. WHEN la contraseña se guarda, THE Sistema SHALL salir del modo de recuperación, mantener la sesión iniciada y llevar al usuario a `/` (o a `/admin` si es administrador).

#### Notas de Implementación

Requiere configurar en Supabase las Redirect URLs del sitio (producción y localhost) y, para uso real, un SMTP propio por el límite de correos del servicio por defecto.

---

### Requisito 28: Identidad del Club

**User Story:** Como club, quiero que la aplicación muestre mi nombre y mi logo de forma consistente para que los usuarios la reconozcan.

#### Criterios de Aceptación

1. THE Sistema SHALL tomar el nombre del club de una única fuente (la variable de entorno `VITE_CLUB_NAME`, con "Club de Tenis Leoncio Prado" como valor por defecto) y usarlo en toda la interfaz, en los mensajes de WhatsApp, en el título de la pestaña del navegador y como nombre de la aplicación instalada; el nombre SHALL NOT estar escrito en otro lugar del código.
2. THE Sistema SHALL permitir, opcionalmente, un texto corto para bajo el icono de la aplicación instalada (`VITE_CLUB_SHORT_NAME`), que por defecto es el nombre completo.
3. THE Sistema SHALL generar el manifiesto de la aplicación y reemplazar el nombre en la página al compilar, de modo que cada ambiente (producción, pruebas, desarrollo) muestre su propio nombre.
4. THE Sistema SHALL mostrar el nombre del club en Configuración solo como información: no se edita ni se guarda en la base de datos, y se indica que se define al publicar la aplicación.
5. THE Sistema SHALL mostrar el logo (medalla) junto al nombre en la barra superior, el panel de administración y las pantallas de inicio de sesión, registro y recuperación de contraseña.
6. THE Sistema SHALL generar los iconos de la PWA a partir del logo mediante `scripts/generate-logo-icons.mjs`.

---

### Requisito 29: Despliegue y Operación

**User Story:** Como responsable del sistema, quiero publicar la aplicación de forma simple y repetible para que los cambios lleguen a los usuarios sin trabajo manual.

#### Criterios de Aceptación

1. THE Sistema SHALL desplegarse en Vercel de forma automática con cada cambio en la rama `main` del repositorio.
2. THE Sistema SHALL reescribir todas las rutas a `index.html` (aplicación de una sola página) y servir `sw.js` sin caché para que las versiones nuevas se apliquen.
3. THE Sistema SHALL servir los archivos de `/assets` con caché de larga duración.
4. THE Sistema SHALL tomar `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` y los datos del club de variables de entorno de cada ambiente, nunca del código.
5. THE Sistema SHALL separar el código en fragmentos (`manualChunks`) y minificar con terser, conservando `console.error` y `console.warn`.
6. THE Sistema SHALL mantener las migraciones SQL numeradas en `supabase/migrations`, que se ejecutan manualmente en el editor SQL de Supabase.

---

### Requisito 30: Gestión de Administradores

**User Story:** Como administrador, quiero convertir a un usuario en administrador, o devolverlo a cliente, desde el panel, para repartir la gestión del club sin tocar la base de datos.

#### Criterios de Aceptación

1. THE Sistema SHALL ofrecer en el panel de administración la pantalla "Usuarios" (`/admin/users`), solo para administradores.
2. WHEN el administrador abre la pantalla, THE Sistema SHALL mostrar por defecto el filtro "Administradores" y cargar solo los administradores; el filtro SHALL permitir también "Clientes" y "Todos".
3. THE Sistema SHALL mostrar de cada usuario: nombre, correo, teléfono, rol, fecha de registro y último ingreso ("Nunca" si no ha ingresado).
4. THE Sistema SHALL permitir buscar por nombre, correo o teléfono, sin una consulta por cada letra, y paginar los resultados de 20 en 20 indicando el rango mostrado y el total.
5. WHEN el administrador elige "Hacer administrador" o "Quitar administrador", THE Sistema SHALL pedir confirmación indicando a quién afecta y qué podrá o dejará de poder hacer, antes de cambiar el rol.
6. THE Sistema SHALL NOT permitir que un administrador se quite el rol a sí mismo, ni dejar al sistema sin administradores, ni siquiera con dos cambios simultáneos; estas reglas SHALL verificarse en la base de datos, no solo en la interfaz.
7. IF el cambio es rechazado, THE Sistema SHALL explicar el motivo en español, mantener abierta la confirmación y no modificar nada.
8. WHEN el rol cambia, THE Sistema SHALL registrar en el log de auditoría la acción "Rol Cambiado" con el administrador que lo hizo, el rol anterior, el rol nuevo y el nombre y correo del usuario afectado.
9. WHEN se le quita el rol a un usuario, THE Sistema SHALL negarle de inmediato el acceso a los datos de administración (las políticas leen el rol en cada consulta); la interfaz SHALL actualizarse cuando el usuario recargue la página o vuelva a entrar. Lo mismo SHALL valer para quien recibe el rol.
10. THE Sistema SHALL obtener el correo y el último ingreso mediante una función de base de datos que solo responde a administradores, porque esos datos viven en el servicio de autenticación y no en `profiles`.
11. WHERE el ancho de pantalla es menor a 768 px, THE Sistema SHALL mostrar cada usuario como una tarjeta en lugar de la tabla.

#### Notas de Implementación

Funciones `admin_list_users` y `admin_set_user_role` (migración 10). El primer administrador de un sistema nuevo se crea directamente en la base de datos.

---

## Anexos

### Patrones de Prueba de Corrección Recomendados

#### Invariantes

- El precio calculado nunca debe ser negativo.
- La suma de reservas confirmadas más pendientes por día no puede exceder el número de canchas × bloques disponibles.
- Un bloque no puede estar en dos estados contradictorios simultáneamente.
- Los timestamps de creación siempre deben ser menores o iguales a timestamps de modificación.

#### Propiedades de Viaje Redondo (Round Trip)

- Parsear → formatear → parsear una fecha debe producir resultado equivalente.
- Serializar → deserializar un objeto de reserva debe producir objeto equivalente.

#### Idempotencia

- Crear múltiples reservas con mismos datos debe fallar después del primer intento (unique constraint).
- Confirmar una reserva ya confirmada debe ser idempotente.
- Cancelar una reserva ya cancelada debe ser idempotente.

#### Propiedades Metamórficas

- El precio de mañana a las 9am debe ser igual que el precio hoy a las 9am si tienen el mismo rango tarifario.
- El número de bloques disponibles para Cancha 1 más el número de bloques ocupados nunca supera el total de bloques en el día.

#### Condiciones de Error

- Cargar archivo de comprobante que no sea imagen debe fallar con error claro.
- Intentar reservar bloque pasado debe fallar.
- Intentar reservar bloque ya confirmado por otro debe fallar.
- Transición de estados inválidos debe fallar.

### Criterios de Decisión para Pruebas Basadas en Propiedades

| Requisito | Tipo de Prueba | Justificación |
|-----------|----------------|---------------|
| Cálculo de tarifas | PBT (100+ casos) | El precio varía según hora, fecha, tarifa configurada; 100 casos testean todos los rangos |
| Calendario de disponibilidad | PBT (50 casos) | Comportamiento varía con fecha; casos extremo (inicio/fin de mes, leap year) |
| Estados de reserva | Integración (5 casos) | Máquina de estados finita, transiciones bien definidas |
| Validación de comprobante | Unit test (10 casos) | Tipos MIME y tamaños son finitos, no varían con input |
| Autenticación y RLS | Integración (8 casos) | Depende de Supabase Auth, no requiere PBT |
| PWA offline | Smoke test (1 caso) | Comportamiento binario online/offline, no varía |
| UI responsiva | Manual (3 viewports) | Requiere evaluación visual |

### Datos de Demostración (Ficticios)

Los siguientes son datos de prueba claramente marcados como ficticios:

```sql
-- Primer administrador
INSERT INTO auth.users (id, email, created_at) VALUES 
  ('00000000-0000-0000-0000-000000000001', 'admin@clubtenis.demo', NOW());

INSERT INTO profiles (id, full_name, role) VALUES 
  ('00000000-0000-0000-0000-000000000001', 'Administrador Demo', 'administrador');

-- Canchas
INSERT INTO courts (id, name, is_active) VALUES 
  (1, 'Cancha 1', true),
  (2, 'Cancha 2', true);

-- Tarifas demo
INSERT INTO fare_ranges (id, start_hour, end_hour, price, is_active) VALUES 
  (1, 7, 12, 50.00, true),   -- Mañana: S/ 50
  (2, 12, 17, 60.00, true),  -- Tarde: S/ 60
  (3, 17, 22, 80.00, true);  -- Noche: S/ 80

-- Cliente demo (password: cliente123)
INSERT INTO auth.users (id, email, created_at) VALUES 
  ('00000000-0000-0000-0000-000000000002', 'cliente@demo.demo', NOW());

INSERT INTO profiles (id, full_name, role) VALUES 
  ('00000000-0000-0000-0000-000000000002', 'Cliente Demo', 'cliente');

-- Datos de contacto demo
INSERT INTO settings (key, value) VALUES 
  ('yape_number', '999888777'),
  ('plin_number', '999888777'),
  ('whatsapp_number', '51999888777'),
  ('club_name', 'Club Leoncio Prado Tenis');
```