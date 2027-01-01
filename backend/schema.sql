CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================
-- 1. EMPLOYEES
-- =====================================================

CREATE TABLE employees (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    entra_tenant_id UUID NOT NULL,
    entra_object_id UUID NOT NULL,

    email TEXT NOT NULL,
    display_name TEXT NOT NULL,

    role TEXT NOT NULL CHECK (
        role IN (
            'LEADER',
            'MANAGER',
            'SUPPORT_STAFF'
        )
    ),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT employees_entra_identity_unique
        UNIQUE (entra_tenant_id, entra_object_id)
);

CREATE UNIQUE INDEX employees_email_unique_ci
    ON employees (LOWER(email));


-- =====================================================
-- 2. MANAGER - SUPPORT STAFF ASSIGNMENTS
-- =====================================================

CREATE TABLE manager_support_assignments (
    manager_id UUID NOT NULL
        REFERENCES employees(id),

    support_staff_id UUID NOT NULL
        REFERENCES employees(id),

    assigned_by UUID NOT NULL
        REFERENCES employees(id),

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (
        manager_id,
        support_staff_id
    ),

    CHECK (manager_id <> support_staff_id)
);

CREATE INDEX manager_support_staff_idx
    ON manager_support_assignments (support_staff_id);


-- =====================================================
-- 3. TENDERS MASTER TABLE
-- =====================================================

CREATE TABLE tenders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- SAP PR number / unique tender reference
    tender_number TEXT UNIQUE,

    description TEXT NOT NULL,

    -- Responsible manager is optional
    manager_id UUID
        REFERENCES employees(id),

    -- Authenticated employee who created the tender
    created_by UUID NOT NULL
        REFERENCES employees(id),

    status TEXT NOT NULL DEFAULT 'DRAFT'
        CHECK (
            status IN (
                'DRAFT',
                'PUBLISHED',
                'CLOSED'
            )
        ),

    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX tenders_manager_idx
    ON tenders (manager_id)
    WHERE is_deleted = FALSE;

CREATE INDEX tenders_creator_idx
    ON tenders (created_by)
    WHERE is_deleted = FALSE;

CREATE INDEX tenders_created_at_idx
    ON tenders (created_at DESC)
    WHERE is_deleted = FALSE;


-- =====================================================
-- 4. TENDER GROUP DATA
-- =====================================================

CREATE TABLE tender_group_data (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tender_id UUID NOT NULL
        REFERENCES tenders(id)
        ON DELETE CASCADE,

    group_number INTEGER NOT NULL
        CHECK (
            group_number BETWEEN 1 AND 8
        ),

    -- All fields from the React frontend
    group_data JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_by UUID NOT NULL
        REFERENCES employees(id),

    updated_by UUID NOT NULL
        REFERENCES employees(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT tender_group_unique
        UNIQUE (tender_id, group_number)
);


CREATE INDEX tender_group_data_tender_idx
    ON tender_group_data (tender_id);

CREATE INDEX tender_group_data_json_idx
    ON tender_group_data USING GIN (group_data);


-- =====================================================
-- 5. DELETION REQUESTS
-- =====================================================

CREATE TABLE deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    tender_id UUID NOT NULL
        REFERENCES tenders(id),

    requested_by UUID NOT NULL
        REFERENCES employees(id),

    reviewed_by UUID
        REFERENCES employees(id),

    reason TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'APPROVED',
                'REJECTED'
            )
        ),

    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    reviewed_at TIMESTAMPTZ
);


CREATE INDEX deletion_requests_status_idx
    ON deletion_requests (
        status,
        requested_at DESC
    );


-- =====================================================
-- 6. AUDIT LOGS
-- =====================================================

CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY
        PRIMARY KEY,

    actor_id UUID
        REFERENCES employees(id),

    action TEXT NOT NULL,

    entity_type TEXT NOT NULL,

    entity_id TEXT,

    details JSONB NOT NULL DEFAULT '{}'::JSONB,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE INDEX audit_logs_actor_created_idx
    ON audit_logs (
        actor_id,
        created_at DESC
    );

CREATE INDEX audit_logs_entity_idx
    ON audit_logs (
        entity_type,
        entity_id
    );

CREATE INDEX audit_logs_created_idx
    ON audit_logs (created_at DESC);


-- =====================================================
-- 7. TENDER MATERIAL / SERVICE GROUPS   (NEW)
--    One row per group code, e.g. W10, W01
-- =====================================================

CREATE TABLE tender_material_groups (
    tender_id UUID NOT NULL
        REFERENCES tenders(id)
        ON DELETE CASCADE,

    group_code TEXT NOT NULL
        CHECK (group_code ~ '^[A-Z0-9_-]{1,20}$'),

    created_by UUID NOT NULL
        REFERENCES employees(id),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (tender_id, group_code)
);

CREATE INDEX tender_material_groups_code_idx
    ON tender_material_groups (group_code);


-- =====================================================
-- MIGRATION ONLY (if the other tables already exist,
-- run just this block instead of the whole file)
-- =====================================================
-- DROP TABLE IF EXISTS tender_items;
-- CREATE TABLE tender_material_groups ( ... as above ... );