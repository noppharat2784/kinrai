# KINRAI

### Less Waiting. More Living.

**An AI-powered food service platform that transforms reservations and customer intent into actionable demand intelligence.**

`Working Prototype` · `FoodTech` · `AI-Assisted Decision Support`

**National Finalist — TRUE x Google AI for Future Workforce 2026**

Developed by Team KINRAI, Vongchavalitkul University, Thailand.

---

## 1. Overview

KINRAI is a food service platform designed to reduce demand uncertainty, improve the customer experience, and support better operational decisions for food vendors.

Traditional food service environments operate with limited visibility into future demand. Customers often arrive without knowing food availability or waiting times, while vendors prepare meals based on experience and uncertain demand estimates.

KINRAI introduces a reservation-first approach that connects customer demand with vendor operations before customers physically arrive.

By combining structured reservation data, customer intent signals, and AI-assisted workflows, KINRAI establishes a foundation for more intelligent and demand-driven food service operations.

## 2. The Problem

Food service environments face an information asymmetry between customers and vendors.

### Customers

- Uncertain food availability.
- Unpredictable waiting times.
- Limited visibility into menus and promotions.
- Time lost during peak service hours.

### Vendors

- Limited visibility into upcoming demand.
- Difficulty determining appropriate preparation quantities.
- Risk of overproduction and food waste.
- Missed sales opportunities caused by insufficient preparation.
- Limited access to operational intelligence.

### Venue Operators

- Limited visibility into overall food service demand.
- Congestion during peak hours.
- Difficulty coordinating service improvements across vendors.

These challenges originate from a shared problem: **the absence of actionable demand signals before service takes place.**

## 3. Our Solution

KINRAI shifts food service operations from a predominantly supply-driven model toward a more demand-informed model.

The platform connects three fundamental capabilities:

| Capability | Purpose |
|---|---|
| Smart Reservations | Capture confirmed customer demand before service. |
| Customer Intent Discovery | Identify additional demand beyond confirmed reservations. |
| Demand Intelligence | Transform demand signals into actionable operational insights. |

Rather than functioning solely as a food ordering application, KINRAI is designed as a decision-support platform for food service operations.

## 4. Core Features

### Customer Experience

- Browse food offerings within a participating venue.
- Discover available menus and reservation opportunities.
- Search for meals using natural language.
- Reserve meals for designated pickup periods.
- View remaining reservation availability.
- Express interest when reservation availability is insufficient.

### Vendor Operations

- Create food reservation offers.
- Configure menus, prices, reservation quotas, and pickup periods.
- Generate structured reservation drafts using natural language.
- Review and approve AI-generated drafts before publishing.
- Monitor confirmed reservations and remaining availability.
- Discover additional customer demand signals.
- Review AI-assisted operational insights.

### Demand Intelligence

- Aggregate confirmed reservations.
- Distinguish confirmed demand from unconfirmed customer interest.
- Identify potential demand-capacity mismatches.
- Generate grounded explanations from structured operational data.
- Support vendor decisions without automatically committing additional inventory.

## 5. AI Integration

KINRAI uses AI as an operational assistant rather than an autonomous decision-maker.

Its AI capabilities are designed to reduce operational friction and improve the interpretation of structured business data.

### AI-Assisted Vendor Setup

Vendors can describe a reservation offer using natural language.

For example:

> Open reservations for 20 servings of garlic chicken at 45 baht per serving, with pickup between 12:00 and 12:10.

The AI assistant extracts relevant information and generates a structured draft containing:

- Menu information.
- Price.
- Reservation quantity.
- Pickup period.

The vendor reviews and confirms the draft before publication.

### Intelligent Meal Discovery

Customers can describe their preferences using natural language.

For example:

> Find a meal under 50 baht that I can pick up around noon.

AI interprets the request, while application-level filtering and ranking identify relevant available offerings.

### AI-Assisted Business Insights

KINRAI combines confirmed reservation data and customer intent signals to generate understandable operational insights.

The application calculates relevant business metrics using structured data. AI assists in explaining those metrics and potential operational opportunities.

Recommendations are advisory and remain subject to vendor approval.

## 6. Human-in-the-Loop Decision Model

**AI Recommends. Vendor Decides. Customer Chooses.**

KINRAI maintains a clear separation between intelligence, business decisions, and operational execution.

```mermaid
flowchart TD
    A[Customer Demand Signals] --> B[Demand Intelligence]
    B --> C[AI-Assisted Recommendations]
    C --> D[Vendor Review]
    D --> E{Vendor Decision}
    E -->|Accept| F[Execute Approved Plan]
    E -->|Adjust| F
    E -->|Decline| G[Maintain Existing Plan]
    F --> H[Updated Customer Availability]
```

AI-generated recommendations do not automatically modify reservation quotas, create customer bookings, or commit vendor inventory.

Vendors retain control over their operational decisions.

## 7. Demand Intelligence Model

KINRAI distinguishes different types of demand evidence.

| Demand Signal | Description |
|---|---|
| Confirmed Reservations | Customer commitments for specific food offerings and pickup periods. |
| Customer Intent | Expressed interest that has not become a confirmed reservation. |
| Reservation Availability | Remaining vendor-defined reservation capacity. |
| Historical Demand | Accumulated demand observations intended to support future analysis. |

For example, consider a vendor with:

- 10 confirmed meal reservations.
- 8 additional customers expressing interest.
- No remaining reservation availability.

KINRAI may identify an opportunity to increase reservation availability if the vendor has sufficient operational capacity.

However, additional customer interest is not treated as confirmed sales, and additional reservations are not created automatically.

This distinction supports more responsible and interpretable operational decision-making.

## 8. System Architecture

KINRAI is developed as a full-stack web application with separate presentation, application, domain, and AI integration responsibilities.

```mermaid
flowchart TB
    subgraph Presentation
        A[Customer Interface]
        B[Vendor Dashboard]
    end

    subgraph Application
        C[Express API]
        D[Reservation Services]
        E[Demand Intelligence Services]
        F[AI Service Layer]
    end

    subgraph Infrastructure
        G[Prototype Runtime Storage]
        H[Firebase Services]
        I[Google Gemini API]
    end

    A --> C
    B --> C
    C --> D
    C --> E
    C --> F
    D --> G
    E --> G
    E --> F
    C -.-> H
    F --> I
```

The architecture separates AI-assisted interpretation from deterministic business logic.

Reservation constraints and business rules remain application-controlled rather than being delegated to a language model.

The current prototype uses in-memory storage for core reservation and demand workflows. Durable persistence and distributed state management are future engineering priorities.

## 9. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript |
| UI Styling | Tailwind CSS |
| Build Tool | Vite |
| Backend | Node.js, Express |
| AI Integration | Google Gemini API |
| Supporting Services | Firebase |
| Prototype Storage | In-memory repositories |
| Testing | Node.js Test Runner, TypeScript |
| Prototype Environment | Google AI Studio |
| Version Control | Git, GitHub |

## 10. Engineering Principles

KINRAI is designed around several software engineering principles.

### Deterministic Business Logic

Critical reservation operations and business constraints are enforced through application logic rather than relying on AI-generated decisions.

### Structured AI Integration

AI outputs are interpreted as structured application data and reviewed before operational execution.

### Separation of Responsibilities

Frontend interactions, domain logic, AI integration, and infrastructure concerns are separated to improve maintainability.

### Reservation Integrity

Reservation availability, confirmed bookings, and customer intent are treated as distinct domain concepts.

### Human Oversight

Operational recommendations remain subject to vendor approval.

### Graceful Degradation

Core workflows are designed to remain usable when external AI services are temporarily unavailable.

### Cost-Aware AI Engineering

AI requests are managed through caching, request limits, controlled retries, and selective invocation to reduce unnecessary API usage.

## 11. Reliability and Error Recovery

KINRAI incorporates reliability mechanisms to address external AI service limitations and asynchronous application behavior.

These include:

- Session-aware request limiting.
- IP-based request protection.
- Bounded retries for transient provider failures.
- Request timeouts.
- Request deduplication.
- Structured error classification.
- Request cancellation.
- Protection against stale asynchronous responses.
- Manual fallback workflows.
- Diagnostic request logging.

These mechanisms are intended to improve prototype reliability while operating within limited AI API resources.

Production-grade distributed rate limiting, durable persistence, and comprehensive deployment security remain future engineering work.

## 12. AI Development Roadmap

KINRAI follows an incremental AI development strategy.

| Phase | Focus | Status |
|---|---|---|
| Phase 1 — Assist | Natural-language vendor setup and intelligent meal discovery. | Prototype implemented |
| Phase 2 — Understand | Customer intent discovery, demand analysis, and AI-assisted explanations. | Prototype implemented |
| Phase 3 — Predict | Historical demand modeling and predictive analytics. | Planned |
| Phase 4 — Optimize | Capacity allocation and operational optimization recommendations. | Planned |

### Phase 1 — Assist

Reduce friction in customer and vendor workflows through natural-language interaction.

### Phase 2 — Understand

Transform reservation and customer intent data into interpretable operational insights.

### Phase 3 — Predict

Investigate statistical forecasting and machine learning approaches using accumulated operational data.

Predictive models will be evaluated against appropriate statistical baselines before operational adoption.

### Phase 4 — Optimize

Explore demand-informed preparation planning, reservation capacity allocation, and operational recommendations.

Vendor authority and physical operational constraints will remain fundamental requirements.

## 13. Business Model

KINRAI explores a vendor-oriented business model that avoids imposing mandatory platform fees on students.

Potential revenue streams include:

- Vendor subscriptions.
- Premium AI-assisted operational tools.
- Promotional visibility services.
- Advanced business analytics.
- Venue-level management solutions.

These revenue streams represent proposed business opportunities and have not yet been commercially validated.

## 14. Target Markets

KINRAI initially focuses on university food service environments as a controlled setting for product validation.

Potential expansion opportunities include:

- Corporate cafeterias.
- Workplace dining facilities.
- Food courts.
- Institutional food service environments.
- Other multi-vendor dining venues.

The long-term vision is to establish a reusable demand intelligence platform for food service operations.

## 15. Project Status

**Current Status: Working Prototype**

The project demonstrates the core reservation-first workflow and AI-assisted demand intelligence capabilities.

### Implemented at Prototype Level

- [x] Customer food discovery.
- [x] Vendor reservation offer management.
- [x] AI-assisted reservation draft generation.
- [x] Customer reservation workflows.
- [x] Reservation availability updates.
- [x] Vendor reservation summaries.
- [x] Customer intent discovery.
- [x] AI-assisted business insights.
- [x] AI request reliability and error recovery mechanisms.

### Future Engineering Work

- [ ] Durable reservation and demand data persistence.
- [ ] Production-grade authentication and authorization.
- [ ] Distributed rate limiting and shared runtime state.
- [ ] Comprehensive observability and monitoring.
- [ ] Load testing and scalability validation.
- [ ] Real-world pilot deployment and user validation.
- [ ] Historical demand modeling.
- [ ] Predictive demand forecasting.
- [ ] Capacity optimization.
- [ ] Multi-venue operational management.

## 16. Live Prototype

[Explore the KINRAI Prototype](https://ais-pre-24louxdksswgrfcdie2tld-390002771543.asia-east1.run.app/)

The demonstration environment is intended for product evaluation and prototype exploration.

Availability may depend on the hosting environment and external AI API limits.

## 17. Local Development

### Prerequisites

- Node.js
- npm or a compatible package manager
- Google Gemini API key
- Firebase configuration where required

### Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/kinrai.git
cd kinrai
```

### Install Dependencies

```bash
npm install
```

### Environment Configuration

Create the required local environment configuration based on the repository's environment template.

```env
GEMINI_API_KEY=your_api_key
GEMINI_MODEL_ID=gemini-3.5-flash-lite
GEMINI_MAX_REQUESTS_PER_MINUTE=5
GEMINI_MAX_REQUESTS_PER_SESSION=50
GEMINI_TIMEOUT_MS=20000
```

Configure request limits according to the actual Gemini API project quota.

Never commit API keys, credentials, or private environment configuration to version control.

### Start Development Server

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Type Checking

```bash
npm run lint
```

### Run Automated Tests

```bash
npx tsx --test tests/*.test.ts
```

Refer to the current repository configuration for the exact runtime requirements and supported development commands.

## 18. Competition and Recognition

### TRUE x Google AI for Future Workforce 2026

**National Finalist**

KINRAI was developed as an AI-assisted food service innovation project addressing demand uncertainty, operational efficiency, and customer experience.

The project brings together product development, software engineering, business strategy, and applied artificial intelligence.

## 19. Team

KINRAI is developed by a multidisciplinary student team from Vongchavalitkul University, Thailand.

The team combines expertise and responsibilities across:

- Product strategy and business development.
- Software engineering and system architecture.
- AI integration and application development.
- User experience and prototype development.
- Business model design and product validation.

## 20. Limitations

KINRAI is currently a working prototype and research-oriented product development initiative.

The current implementation is not intended to be treated as a production-ready food service management system.

Known limitations include:

- Process-local storage for core prototype workflows.
- Dependency on external AI API availability.
- Limited real-world operational validation.
- No validated predictive demand forecasting model.
- Incomplete production security and scalability infrastructure.

Future development will prioritize system reliability, data integrity, operational validation, and responsible AI integration.

## 21. Vision

KINRAI envisions a future where food service operations are informed by real customer demand rather than relying entirely on uncertainty and estimation.

By connecting customer intent, reservation commitments, and operational intelligence, KINRAI aims to help vendors prepare more effectively while allowing customers to spend less time waiting.

---

**KINRAI**

From reservations to demand intelligence.

**Less Waiting. More Living.**

Developed in Thailand · Established 2026
