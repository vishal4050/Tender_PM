
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entra_tenant_id UUID NOT NULL,
    entra_object_id UUID NOT NULL,
    email TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (
        role IN ('LEADER', 'MANAGER', 'SUPPORT_STAFF')
    ),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT employees_entra_identity_unique
        UNIQUE (entra_tenant_id, entra_object_id)
);

CREATE UNIQUE INDEX employees_email_unique_ci
    ON employees (LOWER(email));

CREATE TABLE manager_support_assignments (
    manager_id UUID NOT NULL
        REFERENCES employees(id),
    support_staff_id UUID NOT NULL
        REFERENCES employees(id),
    assigned_by UUID NOT NULL
        REFERENCES employees(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (manager_id, support_staff_id),
    CHECK (manager_id <> support_staff_id)
);

CREATE TABLE tenders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_number TEXT UNIQUE,
    description TEXT NOT NULL,
    manager_id UUID NOT NULL REFERENCES employees(id),
    created_by UUID NOT NULL REFERENCES employees(id),
    status TEXT NOT NULL DEFAULT 'DRAFT',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tender_id UUID NOT NULL REFERENCES tenders(id),
    requested_by UUID NOT NULL REFERENCES employees(id),
    reviewed_by UUID REFERENCES employees(id),
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ
);

CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id UUID REFERENCES employees(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    details JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX audit_logs_actor_created_idx
    ON audit_logs (actor_id, created_at DESC);

CREATE INDEX tenders_manager_idx
    ON tenders (manager_id)
    WHERE is_deleted = FALSE;

CREATE INDEX deletion_requests_status_idx
    ON deletion_requests (status, requested_at DESC);
