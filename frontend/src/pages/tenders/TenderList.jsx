import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../services/api";
import { TENDER_TYPES, STATUSES, formatDateTime } from "./tenderConfig";
import "./TenderList.css";

// Change these if your routes are different.
const ROUTES = {
  create: "/tenders/create",
  view: (id) => `/tenders/${id}`,
};

const SORTS = [
  ["newest", "Newest first"],
  ["oldest", "Oldest first"],
  ["number", "PR number"],
  ["manager", "Manager name"],
  ["group", "Material group"],
];

const PAGE_SIZE = 20;

const emptyFilters = {
  q: "",
  manager_id: "",
  group: "",
  status: "",
  tender_type: "",
  sort: "newest",
};

export default function TenderList() {
  const navigate = useNavigate();

  const [filters, setFilters] = useState(emptyFilters);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [options, setOptions] = useState({ managers: [], groups: [] });
  const [tenders, setTenders] = useState([]);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* Debounce the search box */
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((previous) =>
        previous.q === search.trim()
          ? previous
          : { ...previous, q: search.trim() }
      );
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  /* Dropdown options (managers and group codes) */
  useEffect(() => {
    let cancelled = false;

    apiRequest("/api/tenders/filters")
      .then((result) => {
        if (!cancelled) {
          setOptions({
            managers: result?.managers || [],
            groups: result?.groups || [],
          });
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  /* Tender list */
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams();

        Object.entries(filters).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });

        params.set("page", String(page));
        params.set("page_size", String(PAGE_SIZE));

        const result = await apiRequest(`/api/tenders?${params.toString()}`);

        if (!cancelled) {
          setTenders(result?.tenders || []);
          setTotal(result?.total || 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to load tenders.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [filters, page]);

  function updateFilter(name, value) {
    setFilters((previous) => ({ ...previous, [name]: value }));
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setFilters(emptyFilters);
    setPage(1);
  }

  const hasFilters =
    Object.entries(filters).some(
      ([key, value]) => key !== "sort" && value
    ) || search;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <main className="tl">
      <header className="tl-header">
        <div>
          <h1>Tenders</h1>
          <p>
            {loading
              ? "Loading…"
              : `${total} ${total === 1 ? "tender" : "tenders"}`}
          </p>
        </div>

        <button
          type="button"
          className="tl-primary"
          onClick={() => navigate(ROUTES.create)}
        >
          New tender
        </button>
      </header>

      {/* FILTERS */}

      <section className="tl-filters" aria-label="Filter tenders">
        <input
          className="tl-search"
          type="search"
          value={search}
          placeholder="Search by PR number or description"
          onChange={(event) => setSearch(event.target.value)}
        />

        <label>
          <span>Manager</span>
          <select
            value={filters.manager_id}
            onChange={(event) => updateFilter("manager_id", event.target.value)}
          >
            <option value="">All managers</option>
            <option value="none">Unassigned</option>
            {options.managers.map((manager) => (
              <option key={manager.id} value={manager.id}>
                {manager.display_name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Material group</span>
          <select
            value={filters.group}
            onChange={(event) => updateFilter("group", event.target.value)}
          >
            <option value="">All groups</option>
            {options.groups.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Type</span>
          <select
            value={filters.tender_type}
            onChange={(event) => updateFilter("tender_type", event.target.value)}
          >
            <option value="">All types</option>
            {TENDER_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Status</span>
          <select
            value={filters.status}
            onChange={(event) => updateFilter("status", event.target.value)}
          >
            <option value="">Any status</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status.charAt(0) + status.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Sort by</span>
          <select
            value={filters.sort}
            onChange={(event) => updateFilter("sort", event.target.value)}
          >
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>

        {hasFilters && (
          <button type="button" className="tl-link" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </section>

      {error && <p className="tl-error">{error}</p>}

      {/* LIST */}

      <section className="tl-list">
        {!loading && !error && tenders.length === 0 && (
          <div className="tl-empty">
            <p>
              {hasFilters
                ? "No tenders match these filters."
                : "No tenders yet. Create the first one."}
            </p>
            {hasFilters && (
              <button type="button" className="tl-link" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        )}

        {tenders.map((tender) => (
          <article
            key={tender.id}
            className="tl-card"
            tabIndex={0}
            onClick={() => navigate(ROUTES.view(tender.id))}
            onKeyDown={(event) => {
              if (event.key === "Enter") navigate(ROUTES.view(tender.id));
            }}
          >
            <div className="tl-card-top">
              <h2>{tender.tender_number || "No PR number"}</h2>
              <span
                className={`tl-badge tl-badge-${String(
                  tender.status
                ).toLowerCase()}`}
              >
                {tender.status.charAt(0) + tender.status.slice(1).toLowerCase()}
              </span>
              <div className="tl-actions">
                <button
                  type="button"
                  className="tl-view"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigate(ROUTES.view(tender.id));
                  }}
                >
                  View
                </button>

                <button
                  type="button"
                  className="tl-edit"
                  onClick={(event) => {
                    event.stopPropagation();
                    navigate(`${ROUTES.view(tender.id)}?edit=1`);
                  }}
                >
                  Edit
                </button>
              </div>
            </div>

            <p className="tl-desc">{tender.description}</p>

            {tender.material_groups?.length > 0 && (
              <div className="tl-chips">
                {tender.material_groups.map((code) => (
                  <button
                    type="button"
                    key={code}
                    className="tl-chip"
                    title={`Show only ${code}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      updateFilter("group", code);
                    }}
                  >
                    {code}
                  </button>
                ))}
              </div>
            )}

            <dl className="tl-meta">
              <div>
                <dt>Manager</dt>
                <dd>{tender.manager_name || "Unassigned"}</dd>
              </div>
              <div>
                <dt>Created by</dt>
                <dd>{tender.creator_name || "—"}</dd>
              </div>
              {tender.tender_type && (
                <div>
                  <dt>Type</dt>
                  <dd>{tender.tender_type}</dd>
                </div>
              )}
              {tender.department && (
                <div>
                  <dt>Department</dt>
                  <dd>{tender.department}</dd>
                </div>
              )}
              <div>
                <dt>Created</dt>
                <dd>{formatDateTime(tender.created_at)}</dd>
              </div>
            </dl>
          </article>
        ))}
      </section>

      {/* PAGING */}

      {total > PAGE_SIZE && (
        <nav className="tl-paging" aria-label="Pages">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>

          <span>
            Page {page} of {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </main>
  );
}