# Adaptaphoria - AI Social Media Planner

## Overview

Adaptaphoria is an AI-powered content creation studio designed for social media content generation and scheduling. The application enables users to generate images, videos, and voice content using various AI services (OpenAI DALL-E, Google Veo, ElevenLabs), manage digital assets, and publish content through Blotato integration.

The project follows a full-stack TypeScript architecture with a React frontend and Express backend, using PostgreSQL for data persistence.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS v4 with custom theme variables for dark mode cyber aesthetic
- **Build Tool**: Vite with custom plugins for meta images and Replit integration

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **API Design**: RESTful endpoints under `/api` prefix
- **Database ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema Validation**: Zod with drizzle-zod integration for type-safe schemas
- **Development**: tsx for TypeScript execution, Vite middleware for HMR

### Data Storage
- **Database**: PostgreSQL (required via DATABASE_URL environment variable)
- **Schema Location**: `shared/schema.ts` (shared between client and server)
- **Tables**: 
  - `users` - Authentication (id, username, password)
  - `assets` - Media library (images, videos, audio with tags)
  - `projects` - Content projects with prompts and generated assets
  - `integrationConfigs` - API key storage for external services

### AI Service Integrations
- **OpenAI**: Image generation via DALL-E 3 API
- **ElevenLabs**: Text-to-speech voice synthesis
- **Google Veo**: Video generation (long-running operation pattern)
- **Blotato**: Social media post scheduling and network management

### Project Structure
```
client/           # React frontend application
  src/
    components/   # UI components (layout, ui library)
    pages/        # Route components (Dashboard, Studio, Assets, Integrations)
    hooks/        # Custom React hooks
    lib/          # Utilities, API client, query configuration
server/           # Express backend
  services/       # External API service wrappers
  routes.ts       # API endpoint definitions
  storage.ts      # Database access layer
  db.ts           # Database connection
shared/           # Shared TypeScript types and schemas
  schema.ts       # Drizzle schema definitions
```

### Key Design Decisions
- **Monorepo Structure**: Client and server share types via the `shared/` directory
- **Type Safety**: End-to-end TypeScript with Zod validation ensures runtime safety
- **Component Library**: shadcn/ui provides accessible, customizable components without heavy dependencies
- **Path Aliases**: `@/` maps to client source, `@shared/` to shared code for clean imports

## External Dependencies

### Required Environment Variables
- `DATABASE_URL` - PostgreSQL connection string (required for app to start)

### AI Service API Keys (configured via Integrations page)
- OpenAI API key for DALL-E image generation
- ElevenLabs API key for voice synthesis
- Google AI API key for Veo video generation
- Blotato API key for social media publishing

### Third-Party Services
- **PostgreSQL**: Primary database (provision via Replit Database or external provider)
- **OpenAI API**: `https://api.openai.com/v1` for image generation
- **ElevenLabs API**: `https://api.elevenlabs.io/v1` for TTS
- **Google Generative AI**: `https://generativelanguage.googleapis.com/v1beta` for video
- **Blotato API**: `https://api.blotato.com/v1` for social scheduling

### NPM Dependencies (Key Packages)
- `drizzle-orm` + `drizzle-kit` - Database ORM and migrations
- `@tanstack/react-query` - Server state management
- `wouter` - Client-side routing
- `framer-motion` - Animation library
- `lucide-react` - Icon library
- Full shadcn/ui component set via Radix primitives