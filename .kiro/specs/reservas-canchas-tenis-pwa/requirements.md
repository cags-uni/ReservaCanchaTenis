# Requirements Document

## Introduction

Sistema web progresivo (PWA) para el Club Leoncio Prado Tenis que permite gestionar reservas de 2 canchas de tenis. La aplicación incluye un calendario de disponibilidad, flujo de reservas para clientes con pago posterior, panel administrativo para gestión completa de reservas y tarifas, y configuración parametrizable. El frontend utiliza Vite + React + TypeScript + Tailwind CSS con capacidades PWA mediante Serwist. El backend utiliza Supabase como base de datos PostgreSQL, sistema de autenticación y almacenamiento de archivos.

## Glossary

- **Sistema**: PWA de Reservas de Canchas de Tenis
- **Cancha**: Instalación deportiva de tenis identificada por nombre único (Cancha 1, Cancha 2)
- **Bloque**: Período de una hora dentro del horario de atención para una cancha específica
- **Reserva**: Registro de asignación de un bloque a un cliente con datos de contacto
- **Estado de Reserva**: Condición actual de una reserva (pendiente confirmación, confirmada, rechazada, pagada)
- **Estado de Pago**: Condición del proceso de pago (pendiente, voucher recibido, pagado, rechazado, reembolsado)
- **Tarifa**: Precio por hora aplicable según rango de horario configurado
- **Usuario**: Persona con cuenta en el sistema (rol: cliente o administrador)
- **Cliente**: Usuario que realiza reservas sin acceso administrativo
- **Administrador**: Usuario con permisos de gestión total del sistema
- **Voucher**: Comprobante de pago enviado por el cliente como imagen
- **Serwist**: Biblioteca para conversión de PWA con service worker
- **RLS**: Row Level Security - políticas de seguridad a nivel de fila en Supabase

## Requirements

### Requisito 1: Horario de Operación del Sistema

**User Story:** Como sistema, necesito operar dentro del horario de atención establecido para que las reservas solo se puedan realizar dentro de los límites definidos.

#### Criterios de Aceptación

1. WHEN una solicitud de reserva se recibe para una hora fuera del rango 07:00-21:00, THE Sistema SHALL rechazar la reserva con mensaje de error indicando el horario válido.
2. WHEN una solicitud de reserva se recibe para una hora dentro del rango 07:00-21:00, THE Sistema SHALL permitir el procesamiento de la reserva.
3. WHEN el horario de atención cambia, THE Administrador SHALL poder configurar los límites mediante variables de entorno HORA_APERTURA y HORA_CIERRE.

#### Notas de Implementación

Los bloques disponibles son de una hora desde la hora de apertura hasta una hora antes del cierre. Para horario 07:00-22:00, los bloques disponibles son: 07:00-08:00, 08:00-09:00, ..., 21:00-22:00.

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

**User Story:** Como sistema, necesito reflejar el estado actual de cada bloque de reserva para que los usuarios know the disponibilidad y condición de las reservas existentes.

#### Criterios de Aceptación

1. WHEN un bloque no tiene reserva, THE Sistema SHALL mostrar estado "disponible".
2. WHEN una reserva está pendiente de confirmación, THE Sistema SHALL mostrar estado "pendiente de confirmación".
3. WHEN una reserva está confirmada pero sin pago, THE Sistema SHALL mostrar estado "confirmado".
4. WHEN un administrador bloquea un horario, THE Sistema SHALL mostrar estado "bloqueado" con el motivo visible.
5. WHEN el sistema valida disponibilidad de un bloque, THE Sistema SHALL considerar los estados "disponible" como únicos disponibles para nuevas reservas.

#### Notas de Implementación

El estado "pendiente de confirmación" es solo visible para administradores en el flujo de solicitud pendiente.

---

### Requisito 4: Visualización del Calendario de Reservas

**User Story:** Como cliente, quiero ver un calendario con la disponibilidad de ambas canchas para planificar mi reserva.

#### Criterios de Aceptación

1. WHEN el cliente accede a la página de reservas, THE Sistema SHALL mostrar un calendario mensual con navegación a meses anteriores y posteriores.
2. THE Sistema SHALL mostrar las dos canchas con sus bloques de disponibilidad para la fecha seleccionada.
3. WHEN el usuario selecciona una fecha, THE Sistema SHALL cargar y mostrar los bloques disponibles y ocupados de ambas canchas.
4. THE Sistema SHALL usar código de colores para indicar estados: disponible (verde), reservado (amarillo/naranja), bloqueado (rojo).
5. WHEN el cliente selecciona un bloque disponible, THE Sistema SHALL permitir avanzar al formulario de reserva.

---

### Requisito 5: Creación de Reservas por Clientes

**User Story:** Como cliente, quiero reservar una cancha seleccionando fecha, hora y proporcionando mis datos para agendar mi partido.

#### Criterios de Aceptación

1. WHEN el cliente selecciona un bloque disponible, THE Sistema SHALL mostrar formulario con campos: nombre completo, número de WhatsApp.
2. WHEN el cliente envía la solicitud de reserva, THE Sistema SHALL crear un registro en estado "pendiente de confirmación" con la fecha, hora, cancha y datos del cliente.
3. WHEN la reserva se crea exitosamente, THE Sistema SHALL mostrar resumen con precio, estado e instrucciones de pago.
4. THE Sistema SHALL calcular el precio según la tarifa configurada para el rango de horario de la reserva.
5. WHEN la reserva se crea, THE Sistema SHALL enviar notificación interna al administrador (indicador visual en panel).

#### Notas de Implementación

No hay límite de horas consecutivas que un cliente puede reservar. Cada bloque se gestiona independientemente.

---

### Requisito 6: Instrucciones de Pago para Clientes

**User Story:** Como cliente, quiero recibir instrucciones claras sobre cómo pagar mi reserva para completar el proceso correctamente.

#### Criterios de Aceptación

1. WHEN una reserva se crea, THE Sistema SHALL mostrar instrucciones de pago con el monto a pagar.
2. THE Sistema SHALL mostrar los datos de contacto configurados para Yape y Plin.
3. THE Sistema SHALL incluir el número de WhatsApp del club para consultas.
4. WHEN los datos de pago cambian en configuración, THE Sistema SHALL actualizar inmediatamente las instrucciones mostradas.

#### Notas de Implementación

Los datos de pago se configuran mediante variables de entorno YAPE_NUMBER, PLIN_NUMBER, WHATSAPP_NUMBER.

---

### Requisito 7: Envío de Voucher de Pago

**User Story:** Como cliente, quiero poder enviar mi comprobante de pago para que el administrador verifique y confirme mi reserva.

#### Criterios de Aceptación

1. WHEN el cliente desea enviar voucher, THE Sistema SHALL permitir cargar un archivo de imagen (JPG, PNG, WEBP).
2. WHEN el cliente carga un archivo, THE Sistema SHALL validar que el tipo MIME sea imagen y que el tamaño sea menor a 5MB.
3. WHEN la validación falla, THE Sistema SHALL mostrar mensaje de error indicando el problema.
4. WHEN la validación pasa, THE Sistema SHALL guardar el archivo en Supabase Storage y actualizar el estado del pago a "voucher recibido".
5. WHEN el voucher se recibe, THE Sistema SHALL notificar al administrador y mantener el registro con referencia al archivo.

#### Notas de Implementación

El voucher se sube a un bucket privado accesible solo por administradores. La tabla `reservations` almacena la URL del voucher.

---

### Requisito 8: Consulta de Reservas por Clientes

**User Story:** Como cliente, quiero ver mis reservas pasadas y futuras para mantener un registro de mis reservaciones.

#### Criterios de Aceptación

1. WHEN el cliente autenticado accede a su perfil, THE Sistema SHALL mostrar lista de sus reservas ordenadas por fecha descendente.
2. THE Sistema SHALL separar visualmente reservas futuras (pendientes y confirmadas) de reservas pasadas (completadas, rechazadas).
3. THE Sistema SHALL mostrar para cada reserva: fecha, hora, cancha, estado de reserva, estado de pago y acciones disponibles según estado.
4. WHEN el cliente no tiene reservas, THE Sistema SHALL mostrar mensaje indicando la ausencia de reservas con opción de crear una.

---

### Requisito 9: Panel de Administración - Calendario Consolidado

**User Story:** Como administrador, quiero ver ambas canchas con todos sus estados en un calendario unificado para gestionar eficientemente las reservas.

#### Criterios de Aceptación

1. WHEN el administrador accede al panel, THE Sistema SHALL mostrar calendario con vista de ambas canchas simultáneamente.
2. THE Sistema SHALL mostrar todos los estados de reserva: pendiente confirmación, confirmado, rechazado, pagado.
3. THE Sistema SHALL mostrar estados de pago: pendiente, voucher recibido, pagado, rechazado, reembolsado.
4. WHEN el administrador selecciona un bloque, THE Sistema SHALL mostrar modal con detalles completos de la reserva.
5. THE Sistema SHALL incluir controls para filtrar por estado de reserva, estado de pago o fecha.

---

### Requisito 10: Gestión de Solicitudes Pendientes

**User Story:** Como administrador, quiero revisar y responder las solicitudes de reserva pendientes para confirmar o rechazar según disponibilidad y políticas.

#### Criterios de Aceptación

1. WHEN existen reservas pendientes de confirmación, THE Sistema SHALL mostrar indicador numérico en el panel de administración.
2. THE Sistema SHALL listar solicitudes pendientes con datos del cliente, fecha, hora, cancha seleccionada y precio.
3. WHEN el administrador confirma una solicitud, THE Sistema SHALL re-validar disponibilidad del bloque antes de confirmar.
4. IF al confirmar el bloque ya no está disponible, THE Sistema SHALL notificar al administrador y rechazar la reserva automáticamente.
5. WHEN el administrador confirma exitosamente, THE Sistema SHALL cambiar estado a "confirmado" y registrar el ID del administrador que confirmó.
6. WHEN el administrador rechaza, THE Sistema SHALL solicitar motivo de rechazo y cambiar estado a "rechazado" con timestamp y usuario.

#### Notas de Implementación

El log de auditoría se almacena en tabla `reservation_audit_log`.

---

### Requisito 11: Notificación por WhatsApp tras Confirmación

**User Story:** Como administrador, quiero enviar un mensaje por WhatsApp al cliente cuando su reserva sea confirmada para mantener comunicación efectiva.

#### Criterios de Aceptación

1. WHEN una reserva se confirma, THE Sistema SHALL generar enlace de WhatsApp con mensaje prellenado incluyendo datos de la reserva y fecha/hora.
2. THE Sistema SHALL abrir la aplicación de WhatsApp con el número del cliente y mensaje formateado.
3. WHEN el administrador envía el mensaje, THE Sistema SHALL registrar en audit log que se intentó notificar.

#### Notas de Implementación

El enlace usa el formato wa.me/NUMERO?text=MENSAJE_URL_ENCODED.

---

### Requisito 12: Creación Directa de Reservas por Administrador

**User Story:** Como administrador, quiero poder crear reservas directamente desde el calendario para atender solicitudes especiales o reservas telefónicas.

#### Criterios de Aceptación

1. WHEN el administrador selecciona un bloque disponible en el calendario, THE Sistema SHALL mostrar opción de "Crear Reserva Directa".
2. WHEN se selecciona crear reserva directa, THE Sistema SHALL mostrar formulario con campos: seleccionar cliente existente o crear nuevo, nombre, WhatsApp, fecha, hora, cancha, precio editable.
3. WHEN el administrador envía el formulario, THE Sistema SHALL crear la reserva directamente en estado "confirmado" (o "pagado" según preferencia).
4. THE Sistema SHALL registrar en audit log el ID del administrador que creó la reserva y el método (creación directa).

---

### Requisito 13: Bloqueo de Horarios por Administrador

**User Story:** Como administrador, quiero bloquear horarios específicos para events o mantenimiento para que no se puedan reservar.

#### Criterios de Aceptación

1. WHEN el administrador selecciona un bloque, THE Sistema SHALL permitir bloquear el horario con razón/motivo.
2. THE Sistema SHALL mostrar un campo para ingresar el motivo del bloqueo que será visible para todos los usuarios.
3. WHEN el bloqueo se crea, THE Sistema SHALL cambiar estado del bloque a "bloqueado" y almacenar el motivo.
4. THE Sistema SHALL registrar en audit log el ID del administrador, fecha/hora y motivo del bloqueo.
5. WHEN el administrador selecciona un bloque bloqueado, THE Sistema SHALL permitir desbloquear con confirmación.

---

### Requisito 14: Cancelación de Reservas con Motivo

**User Story:** Como administrador, quiero poder cancelar reservas indicando el motivo para mantener trazabilidad de cancelaciones.

#### Criterios de Aceptación

1. WHEN el administrador selecciona una reserva confirmada o pendiente, THE Sistema SHALL mostrar opción de Cancelar.
2. WHEN se solicita cancelación, THE Sistema SHALL requerir ingreso de motivo que será obligatorio.
3. WHEN se confirma la cancelación, THE Sistema SHALL cambiar estado a "rechazado" y almacenar el motivo.
4. THE Sistema SHALL registrar en audit log el ID del administrador que canceló, timestamp y motivo.
5. WHEN una reserva se cancela, THE Sistema SHALL liberar el bloque haciéndolo disponible nuevamente.

---

### Requisito 15: Gestión de Estados de Pago

**User Story:** Como administrador, quiero gestionar el estado de pago de cada reserva para mantener control financiero del club.

#### Criterios de Aceptación

1. WHEN el administrador visualiza una reserva, THE Sistema SHALL mostrar controles para cambiar el estado de pago.
2. THE Sistema SHALL permitir transiciones entre estados: pendiente → voucher recibido → pagado / rechazado / reembolsado.
3. WHEN el estado cambia a "voucher recibido", THE Sistema SHALL mostrar enlace o miniatura del voucher.
4. WHEN el estado cambia a "rechazado" o "reembolsado", THE Sistema SHALL requerir o permitir ingreso de motivo.
5. THE Sistema SHALL registrar cada cambio de estado de pago en audit log con usuario, timestamp, estado anterior, estado nuevo y motivo si aplica.

#### Notas de Implementación

El estado de pago es independiente del estado de reserva. Una reserva puede estar "confirmada" con pago "pendiente" o "pagada".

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

1. WHEN el administrador accede a configuración de tarifas, THE Sistema SHALL mostrar lista de rangos horarios configurados.
2. THE Sistema SHALL permitir crear nuevos rangos con campos: hora inicio, hora fin, precio por hora.
3. WHEN se crea un rango, THE Sistema SHALL validar que no exista superposición con rangos existentes activos.
4. IF se detecta superposición, THE Sistema SHALL rechazar la operación y notificar al administrador.
5. THE Sistema SHALL permitir activar/desactivar rangos sin eliminarlos.
6. WHEN el horario de reserva se determina, THE Sistema SHALL buscar el rango aplicable según la hora y usar su precio.

#### Notas de Implementación

Los rangos pueden ser: 07:00-12:00 precio regular, 12:00-17:00 precio medio, 17:00-22:00 precio premium.

---

### Requisito 18: Configuración de Datos de Contacto

**User Story:** Como administrador, quiero configurar los números de pago y contacto para que se muestren correctamente en la aplicación.

#### Criterios de Aceptación

1. WHEN el administrador accede a configuración, THE Sistema SHALL permitir editar: número de Yape, número de Plin, número de WhatsApp del club.
2. THE Sistema SHALL validar formato de números de teléfono (9 dígitos para Perú).
3. WHEN los datos se guardan, THE Sistema SHALL actualizar inmediatamente las instrucciones en el frontend.
4. THE Sistema SHALL almacenar estos valores en tabla de configuración accesible solo para administradores.

#### Notas de Implementación

Los valores también pueden estar en variables de entorno para producción, con la base de datos como override.

---

### Requisito 19: Autenticación y Roles de Usuario

**User Story:** Como sistema, necesito autenticar usuarios y asignar roles para proteger el acceso a funcionalidades administrativas.

#### Criterios de Aceptación

1. THE Sistema SHALL utilizar Supabase Auth para gestión de autenticación de usuarios.
2. THE Sistema SHALL incluir dos roles: "cliente" y "administrador".
3. WHEN un usuario se registra, THE Sistema SHALL asignar rol "cliente" por defecto.
4. THE Sistema SHALL permitir asignar rol "administrador" solo a usuarios existentes mediante proceso seguro.
5. WHEN un usuario intenta acceder a funcionalidad administrativa, THE Sistema SHALL verificar rol y denegar acceso si no es administrador.

#### Notas de Implementación

El rol se almacena en tabla `profiles` con columna `role`.

---

### Requisito 20: Políticas de Seguridad RLS

**User Story:** Como sistema, necesito proteger los datos a nivel de fila para que usuarios solo accedan a información autorizada.

#### Criterios de Aceptación

1. THE Sistema SHALL implementar Row Level Security en todas las tablas de datos.
2. WHEN un cliente consulta reservas, THE Sistema SHALL retornar solo las reservas donde el cliente sea el owner.
3. WHEN un administrador consulta reservas, THE Sistema SHALL retornar todas las reservas sin restricción.
4. WHEN se intenta modificar registro de otro cliente, THE Sistema SHALL denegar la operación.
5. THE Sistema SHALL proteger la tabla de comprobantes para que solo administradores puedan ver/descargar vouchers.

---

### Requisito 21: PWA y Capacidades Offline

**User Story:** Como usuario, quiero poder instalar la aplicación en mi teléfono y usarla parcialmente sin conexión para mayor conveniencia.

#### Criterios de Aceptación

1. THE Sistema SHALL generar manifest.json instalable con nombre, iconos, colores y pantalla de splash.
2. THE Sistema SHALL registrar service worker que almacena en caché los recursos estáticos del frontend.
3. WHEN el dispositivo está offline, THE Sistema SHALL mostrar versión en caché del frontend con aviso de conectividad limitada.
4. WHEN el dispositivo vuelve a estar online, THE Sistema SHALL sincronizar cambios pendientes si los hay.
5. THE Sistema SHALL usar Serwist para gestión del service worker con estrategia de caché preferentemente network-first.

#### Notas de Implementación

Las operaciones de reserva requieren conexión para escribir en Supabase.

---

### Requisito 22: Interfaz Responsiva

**User Story:** Como usuario, quiero que la aplicación se vea bien en mi teléfono para reservar comodamente desde cualquier dispositivo.

#### Criterios de Aceptación

1. THE Sistema SHALL ser 100% responsivo en todos los tamaños de pantalla.
2. THE Sistema SHALL priorizar diseño para smartphones de 6 pulgadas (ancho típico 360-414px).
3. THE Sistema SHALL usar Tailwind CSS con configuración de breakpoints estándar.
4. WHEN se visualiza en desktop, THE Sistema SHALL centrar contenido con máximo ancho de 1200px.
5. THE Sistema SHALL usar fuente legible (tamaño mínimo 14px para texto regular) y contrastes accesibles.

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

1. WHEN una operación está en progreso, THE Sistema SHALL mostrar indicador visual de carga (spinner o skeleton).
2. WHEN una operación succeeds, THE Sistema SHALL mostrar mensaje de éxito con opción de continuar.
3. WHEN una operación falla, THE Sistema SHALL mostrar mensaje de error descriptivo sin exponer detalles técnicos.
4. WHEN no hay datos para mostrar (calendario vacío, sin reservas), THE Sistema SHALL mostrar estado vacío con mensaje amigable y acción sugerida.
5. THE Sistema SHALL mantener mensajes de error翻译bles y consistentes.

---

### Requisito 25: Protección de Datos Personales

**User Story:** Como sistema, necesito proteger la información personal de los clientes para cumplir con normativas de privacidad.

#### Criterios de Aceptación

1. THE Sistema SHALL almacenar hashes de números de WhatsApp cuando sea posible para verificación sin exponer número completo.
2. THE Sistema SHALL cifrar URLs de vouchers en almacenamiento si Supabase no lo hace por defecto.
3. THE Sistema SHALL implementar políticas de retención para comprobantes (ej: eliminar después de 90 días de pagada la reserva).
4. WHEN un cliente solicita eliminación de datos, THE Sistema SHALL poder eliminar su información personal dejando solo registros anonimizados de reserva.

#### Notas de Implementación

La eliminación de datos debe cumplir con normativas de protección de datos aplicables en Perú.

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

- Cargar archivo de voucher que no sea imagen debe fallar con error claro.
- Intentar reservar bloque pasado debe fallar.
- Intentar reservar bloque ya confirmado por otro debe fallar.
- Transición de estados inválidos debe fallar.

### Criterios de Decisión para Pruebas Basadas en Propiedades

| Requisito | Tipo de Prueba | Justificación |
|-----------|----------------|---------------|
| Cálculo de tarifas | PBT (100+ casos) | El precio varía según hora, fecha, tarifa configurada; 100 casos testean todos los rangos |
| Calendario de disponibilidad | PBT (50 casos) | Comportamiento varía con fecha; casos extremo (inicio/fin de mes, leap year) |
| Estados de reserva | Integración (5 casos) | Máquina de estados finita, transiciones bien definidas |
| Validación de voucher | Unit test (10 casos) | Tipos MIME y tamaños son finitos, no varían con input |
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