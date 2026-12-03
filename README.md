# Cancha Tenis Reservas - PWA

Sistema web progresivo (PWA) para la gestión de reservas de canchas de tenis del Club Leoncio Prado. Esta aplicación permite a los clientes reservar canchas de manera fácil y eficiente, mientras proporciona un panel administrativo completo para la gestión del negocio.

![Project Version](https://img.shields.io/badge/version-1.0.0-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-5.2-3178c6)
![React](https://img.shields.io/badge/React-18.3-61dafb)
![License](https://img.shields.io/badge/License-MIT-green)

## Tabla de Contenidos

- [Características Principales](#características-principales)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Estructura del Proyecto](#estructura-del-proyecto)
- [Configuración](#configuración)
- [Despliegue](#despliegue)
- [Pruebas](#pruebas)
- [Contribución](#contribución)
- [Licencia](#licencia)

---

## Características Principales

### Funcionalidades del Cliente

- **Calendario Interactivo**: Visualización de disponibilidad de canchas por fecha con selector de canchas múltiples
- **Reservas en Tiempo Real**: Selección de horarios disponibles con validación de conflictos
- **Formulario de Reserva**: Captura de datos del cliente con validación de campos requeridos
- **Sistema de Pago**: Instrucciones de pago Yape/Plin con carga de comprobantes
- **Historial de Reservas**: Consulta del estado de todas las reservas del usuario
- **Notificaciones WhatsApp**: Integración directa para confirmar reservas
- **Diseño Responsivo**: Optimizado para dispositivos móviles y escritorio
- **Modo Offline**: Funcionalidad limitada sin conexión a internet

### Funcionalidades de Administración

- **Dashboard Principal**: Vista general de métricas y reservas activas
- **Gestión de Solicitudes**: Aprobación y rechazo de reservas pendientes
- **Calendario Consolidado**: Vista unificada de todas las reservas y bloques
- **Reservas Directas**: Creación manual de reservas por parte del admin
- **Gestión de Pagos**: Revisión y aprobación de comprobantes de pago
- **Bloqueo de Horarios**: Bloqueo de franjas horarias por mantenimiento o eventos
- **Registro de Auditoría**: Historial completo de cambios en reservas
- **Configuración de Tarifas**: Gestión de rangos de precios por horario
- **Gestión de Canchas**: Activación/desactivación de canchas

### Características PWA

- **Instalable**: Puede instalarse como aplicación nativa en Android e iOS
- **Service Worker**: Cacheo de recursos estáticos para funcionamiento offline
- **Manifest**: Configuración completa de iconos y colores de tema
- **Actualizaciones**: Actualización automática del contenido

---

## Tech Stack

### Frontend

| Tecnología | Propósito |
|------------|-----------|
| **React 18** | Framework de interfaz de usuario |
| **TypeScript 5** | Tipado estático para mejor mantenibilidad |
| **Vite 5** | Build tool rápido y moderno |
| **Tailwind CSS 3.4** | Framework de estilos utility-first |
| **React Router v6** | Navegación y rutas de la aplicación |

### Backend y Servicios

| Servicio | Propósito |
|----------|-----------|
| **Supabase** | Backend-as-a-Service con PostgreSQL, Auth y Storage |
| **PostgreSQL 15** | Base de datos relacional |
| **Supabase Auth** | Sistema de autenticación |
| **Supabase Storage** | Almacenamiento de archivos (comprobantes) |

### PWA

| Herramienta | Propósito |
|-------------|-----------|
| **Serwist 9.6** | Generador de Service Worker para Vite |
| **Web App Manifest** | Configuración de la aplicación instalable |

### Testing

| Herramienta | Propósito |
|-------------|-----------|
| **Vitest 4.1** | Framework de pruebas unitarias |
| **React Testing Library** | Pruebas de componentes React |
| **Playwright 1.65** | Pruebas end-to-end |
| **jsdom** | Entorno de pruebas para Node.js |

---

## Getting Started

### Prerrequisitos

- **Node.js** 18.0 o superior
- **npm** 9.0 o superior (incluido con Node.js)
- **Cuenta de Supabase** (gratuita en supabase.com)

### Instalación

1. **Clonar el repositorio**

```bash
git clone https://github.com/tu-usuario/reserva-canchas-tenis-pwa.git
cd reserva-canchas-tenis-pwa
```

2. **Instalar dependencias**

```bash
npm install
```

3. **Configurar variables de entorno**

Copia el archivo de ejemplo y complétalo con tus credenciales:

```bash
cp .env.example .env
```

Edita el archivo `.env` con los valores de tu proyecto Supabase:

```env
# Configuración de Supabase
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-anon-key-public

# Configuración adicional
VITE_CLUB_NAME=Club Leoncio Prado Tenis
VITE_WHATSAPP_NUMBER=51912345678
```

4. **Ejecutar el servidor de desarrollo**

```bash
npm run dev
```

La aplicación estará disponible en `http://localhost:5173`

### Construir para producción

```bash
npm run build
```

Los archivos compilados se generan en la carpeta `dist/`.

### Vista previa del build

```bash
npm run preview
```

---

## Estructura del Proyecto

```
reserva-canchas-tenis-pwa/
├── .env.example              # Plantilla de variables de entorno
├── .kiro/                    # Configuración de specs y tareas
├── dist/                     # Archivos de producción (generado)
├── frontend/                 # Frontend standalone (legacy)
├── public/                   # Archivos públicos estáticos
│   ├── icons/               # Iconos PWA de diferentes tamaños
│   ├── manifest.json        # Manifest de la PWA
│   ├── manifest.webmanifest # Manifest alternativo
│   └── sw.js                # Service Worker personalizado
├── scripts/                  # Scripts de utilidad
├── src/                     # Código fuente principal
│   ├── api/                 # Módulos de API
│   │   ├── auditLog.ts      # API de registro de auditoría
│   │   ├── reservation.ts   # API de reservas
│   │   └── settings.ts      # API de configuraciones
│   ├── components/          # Componentes React
│   │   ├── admin/          # Componentes del panel de admin
│   │   │   ├── AdminCalendar.tsx
│   │   │   ├── AdminDashboard.tsx
│   │   │   ├── AuditLogViewer.tsx
│   │   │   ├── BlockSlotModal.tsx
│   │   │   ├── CancelReservationModal.tsx
│   │   │   ├── DirectReservationModal.tsx
│   │   │   ├── PaymentManagement.tsx
│   │   │   ├── PendingRequests.tsx
│   │   │   └── ReservationDetailModal.tsx
│   │   ├── calendar/       # Componentes del calendario
│   │   │   ├── BlockedSlot.tsx
│   │   │   ├── CalendarView.tsx
│   │   │   ├── CourtSelector.tsx
│   │   │   └── TimeSlot.tsx
│   │   ├── common/         # Componentes reutilizables
│   │   │   ├── Alert.tsx
│   │   │   ├── Button.tsx
│   │   │   ├── Card.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   ├── ErrorBoundary.tsx
│   │   │   ├── FieldError.tsx
│   │   │   ├── Modal.tsx
│   │   │   └── Spinner.tsx
│   │   ├── reservation/    # Componentes de reservas
│   │   │   ├── PaymentSection.tsx
│   │   │   ├── ReservationForm.tsx
│   │   │   └── ReservationSummary.tsx
│   │   └── settings/       # Componentes de configuración
│   │       ├── ContactConfig.tsx
│   │       ├── FareRangesManager.tsx
│   │       └── SettingsPanel.tsx
│   ├── context/            # Contextos de React
│   │   └── AuthContext.tsx  # Estado de autenticación
│   ├── hooks/              # Custom hooks
│   │   ├── useAuth.ts
│   │   ├── useCourts.ts
│   │   ├── useFareRanges.ts
│   │   ├── useReservations.ts
│   │   └── useSettings.ts
│   ├── lib/                # Bibliotecas y configuraciones
│   │   ├── currencyUtils.ts
│   │   ├── dateUtils.ts
│   │   ├── supabase.ts
│   │   └── whatsappUtils.ts
│   ├── pages/              # Páginas de la aplicación
│   │   ├── AdminPage.tsx
│   │   ├── CalendarPage.tsx
│   │   ├── HomePage.tsx
│   │   ├── MyReservationsPage.tsx
│   │   └── SettingsPage.tsx
│   ├── routes.tsx          # Configuración de rutas
│   ├── types/              # Tipos TypeScript
│   │   ├── court.ts
│   │   ├── fare.ts
│   │   ├── index.ts
│   │   ├── reservation.ts
│   │   └── settings.ts
│   ├── utils/              # Utilidades
│   │   └── networkErrors.ts
│   ├── App.tsx             # Componente principal
│   ├── config.ts           # Configuración global
│   ├── index.css           # Estilos globales
│   ├── main.tsx            # Punto de entrada
│   ├── serwist-config.ts   # Configuración PWA
│   └── sw.ts               # Entry point del Service Worker
├── .env.example            # Variables de entorno de ejemplo
├── package.json            # Dependencias y scripts
├── README.md               # Este archivo
├── tailwind.config.js      # Configuración de Tailwind
├── tsconfig.json           # Configuración de TypeScript
└── vite.config.ts          # Configuración de Vite
```

### Propósito de Archivos Clave

| Archivo | Propósito |
|---------|-----------|
| `src/lib/supabase.ts` | Cliente de Supabase configurado |
| `src/routes.tsx` | Definición de rutas de la aplicación |
| `src/context/AuthContext.tsx` | Provider de autenticación |
| `src/serwist-config.ts` | Configuración del Service Worker |
| `src/config.ts` | Constantes globales de la aplicación |
| `tailwind.config.js` | Personalización de Tailwind CSS |

---

## Configuración

### Supabase Setup

1. **Crear un nuevo proyecto** en [supabase.com](https://supabase.com)

2. **Ejecutar el schema de base de datos** en el SQL Editor de Supabase:

```sql
-- Crear tipos enum
CREATE TYPE reservation_status AS ENUM ('pending_confirmation', 'confirmed', 'rejected', 'paid');
CREATE TYPE payment_status AS ENUM ('pending', 'voucher_received', 'paid', 'rejected', 'refunded');
CREATE TYPE user_role AS ENUM ('client', 'administrator');

-- Tabla de canchas
CREATE TABLE courts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insertar canchas por defecto
INSERT INTO courts (name) VALUES ('Cancha 1'), ('Cancha 2');

-- Tabla de perfiles
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  role user_role DEFAULT 'client',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de rangos de tarifas
CREATE TABLE fare_ranges (
  id SERIAL PRIMARY KEY,
  start_hour INTEGER NOT NULL,
  end_hour INTEGER NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insertar tarifas de ejemplo
INSERT INTO fare_ranges (start_hour, end_hour, price) VALUES 
  (7, 12, 50.00),
  (12, 17, 60.00),
  (17, 22, 70.00);

-- Tabla de configuraciones
CREATE TABLE settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(50) NOT NULL UNIQUE,
  value TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de reservas
CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id INTEGER NOT NULL REFERENCES courts(id),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  start_hour INTEGER NOT NULL CHECK (start_hour >= 7 AND start_hour <= 21),
  status reservation_status DEFAULT 'pending_confirmation',
  payment_status payment_status DEFAULT 'pending',
  price DECIMAL(10, 2) NOT NULL,
  customer_name VARCHAR(100),
  customer_phone VARCHAR(20),
  voucher_url TEXT,
  block_reason TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Tabla de auditoría
CREATE TABLE reservation_audit_log (
  id SERIAL PRIMARY KEY,
  reservation_id UUID REFERENCES reservations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  action VARCHAR(50) NOT NULL,
  old_value JSONB,
  new_value JSONB,
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Índices para rendimiento
CREATE INDEX idx_reservations_date_court ON reservations(date, court_id);
CREATE INDEX idx_reservations_user ON reservations(user_id);
CREATE INDEX idx_fare_ranges_active ON fare_ranges(is_active);
```

3. **Configurar Row Level Security (RLS)**

```sql
-- Políticas para la tabla profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Admins can view all profiles" ON profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- Políticas para la tabla reservations
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own reservations" ON reservations
  FOR SELECT USING (
    user_id = auth.uid() OR 
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Users can create reservations" ON reservations
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage all reservations" ON reservations
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );
```

4. **Configurar Storage**

- Crear un bucket privado llamado `vouchers`
- Configurar políticas para permitir carga y descarga solo por usuarios autenticados

5. **Configurar Autenticación**

- Habilitar Email/Password en Supabase Auth
- Opcional: Habilitar Google OAuth

### Variables de Entorno

| Variable | Requerida | Descripción |
|----------|-----------|-------------|
| `VITE_SUPABASE_URL` | Sí | URL del proyecto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Sí | Clave pública anónima de Supabase |
| `VITE_CLUB_NAME` | No | Nombre del club (default: Club Leoncio Prado Tenis) |
| `VITE_WHATSAPP_NUMBER` | No | Número de WhatsApp para notificaciones |

---

## Despliegue

### Construcción para Producción

```bash
npm run build
```

Esto genera los archivos optimizados en la carpeta `dist/`.

### Proveedores de Hosting Recomendados

#### Vercel (Recomendado)

```bash
npm i -g vercel
vercel deploy --prod
```

O conecta tu repositorio de GitHub a Vercel para despliegues automáticos.

#### Netlify

```bash
npm install netlify-cli -g
netlify deploy --prod --dir=dist
```

O conecta tu repositorio de GitHub a Netlify.

#### Cloudflare Pages

```bash
npx wrangler pages deploy dist --project-name=reserva-canchas-tenis
```

#### Firebase Hosting

```bash
firebase init hosting
firebase deploy
```

### Consideraciones para PWA

1. **HTTPS**: El Service Worker requiere HTTPS (funciona en localhost)
2. **Headers**: Asegúrate de servir con los headers correctos:
   - `Service-Worker-Allowed: /`
   - `Cache-Control: no-store` para HTML

3. **Actualizaciones**: La PWA detectará actualizaciones automáticamente

### Estructura de Archivos de Producción

```
dist/
├── assets/
│   ├── index-[hash].css
│   ├── index-[hash].js
│   └── sw.js (generado por Serwist)
├── icons/ (iconos PWA)
├── index.html
├── manifest.webmanifest
└── sw.js (entry point)
```

---

## Pruebas

### Ejecutar Pruebas

```bash
# Ejecutar todas las pruebas
npm test

# Ejecutar pruebas una vez y salir
npm run test:run

# Ejecutar con UI interactiva
npm run test:ui
```

### Estructura de Pruebas

Las pruebas se encuentran en:

- `src/components/**/__tests__/` - Pruebas de componentes
- `src/api/__tests__/` - Pruebas de API
- `src/utils/__tests__/` - Pruebas de utilidades
- `src/**/*.test.ts` - Archivos de prueba unitarios

### Cobertura de Pruebas

- **Unit Tests**: Componentes React, utilidades, hooks personalizados
- **Integración**: Flujos completos de usuario (reserva, admin, auth)
- **E2E**: Rutas críticas usando Playwright

### Problemas Conocidos

1. **Playwright Browser**: Las pruebas de navegador requieren instalación de navegadores
   ```bash
   npx playwright install
   ```

2. **Timeouts**: Algunas pruebas pueden requerir más tiempo en entornos lentos

---

## Contribución

### Cómo Contribuir

1. **Fork** el repositorio
2. Crea una rama para tu funcionalidad (`git checkout -b feature/nueva-funcionalidad`)
3. **Commit** tus cambios (`git commit -m 'Add: nueva funcionalidad'`)
4. **Push** a la rama (`git push origin feature/nueva-funcionalidad`)
5. Abre un **Pull Request**

### Estándares de Código

- **TypeScript**: Tipado estricto, sin `any` implícito
- **ESLint**: Reglas configuradas en `.eslintrc`
- **Prettier**: Formato automático con `npm run lint` (si está configurado)

### Convenciones de Commits

```
feat: Nueva funcionalidad
fix: Corrección de bugs
docs: Cambios en documentación
style: Formateo de código
refactor: Refactorización
test: Agregar/modificar pruebas
chore: Tareas de mantenimiento
```

### Revisión de Pull Requests

- Las pruebas deben pasar antes de merge
- Mínimo 1 aprobación requerida
- Documentar cambios significativos

---

## Licencia

Este proyecto está bajo la Licencia MIT. Consulta el archivo [LICENSE](LICENSE) para más detalles.

```
MIT License

Copyright (c) 2024 Club Leoncio Prado Tenis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Soporte

Para soporte, contacta:

- **Email**: soporte@clubtenis.com
- **WhatsApp**: +51 912 345 678

---

Desarrollado con ❤️ para el Club Leoncio Prado Tenis