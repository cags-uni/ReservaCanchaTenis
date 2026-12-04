# Flujo principal de una reserva

Desde el registro del cliente hasta la confirmación del pago. Para verlo como diagrama, abre este archivo con la vista previa de Markdown de VS Code (extensión *Markdown Preview Mermaid Support*) o pégalo en <https://mermaid.live>.

```mermaid
flowchart TB
    subgraph CLI["👤 CLIENTE"]
        C1([Inicio]) --> C2["Se registra<br/>nombre, correo, WhatsApp +51 y contraseña"]
        C2 --> C3["Verifica su correo<br/>e inicia sesión"]
        C3 --> C4["Elige uno o varios horarios<br/>en la agenda"]
        C4 --> C5["Revisa el resumen y los datos del tenista"]
        C5 --> C6["Confirma la reserva"]
        C6 --> C7["Mis reservas:<br/>Pendiente de confirmación"]
        C8["Mis reservas:<br/>Confirmada · por pagar"] --> C9["Sube uno o varios comprobantes<br/>e indica a qué reservas corresponde cada uno"]
        C9 --> C10["Mis reservas:<br/>Comprobante enviado"]
        C11["Ve el motivo del rechazo<br/>del comprobante"]
        C12["Ve el motivo del rechazo<br/>y el horario queda libre"]
        C13([Reserva pagada])
    end

    subgraph ADM["🛠️ ADMINISTRADOR"]
        A1["Reservas por Confirmar:<br/>revisa las solicitudes de cada cliente"] --> A2{"¿Confirma<br/>la reserva?"}
        A2 -- Sí --> A3["Reserva confirmada<br/>el pago queda pendiente"]
        A2 -- No --> A4["Rechaza indicando el motivo"]
        A5["Pagos: revisa los comprobantes<br/>por revisar"] --> A6{"¿El comprobante<br/>es válido?"}
        A6 -- Sí --> A7["Confirma el pago"]
        A6 -- No --> A8["Rechaza el comprobante<br/>indicando el motivo"]
    end

    C6 -. "Una solicitud por turno" .-> A1
    A3 -. "Se habilita subir comprobante" .-> C8
    A4 -. "Horario liberado" .-> C12
    C10 -. "Comprobante en revisión" .-> A5
    A7 -. "Estado: Pagada" .-> C13
    A8 -. "La reserva sigue confirmada" .-> C11
    C11 --> C9
```

## Estados de la reserva en cada paso

| Paso | Estado de la reserva | Estado del pago | Lo que ve el cliente |
|------|----------------------|-----------------|----------------------|
| El cliente confirma su solicitud | `pending_confirmation` | `pending` | Pendiente de confirmación |
| El administrador confirma | `confirmed` | `pending` | Confirmada · por pagar |
| El administrador rechaza la solicitud | `rejected` | `pending` | Cancelada, con el motivo |
| El cliente sube comprobante(s) | `confirmed` | `voucher_received` | Comprobante enviado |
| El administrador rechaza el comprobante | `confirmed` | `rejected` | Comprobante rechazado, con el motivo |
| El administrador confirma el pago | `confirmed` | `paid` | Pagada |

## Notas

- Cada horario elegido genera una reserva distinta. Con varios horarios, el administrador puede confirmar o rechazar cada uno por separado o todos juntos.
- El pago se habilita **solo después** de la confirmación del administrador.
- Un comprobante puede cubrir todas las reservas o solo algunas. Un mismo cliente puede subir varios.
- El cliente puede cancelar mientras el turno no haya empezado. El horario queda libre.