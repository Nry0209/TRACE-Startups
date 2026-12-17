import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { FilterBar } from './components/FilterBar.jsx';
import { StartupCard } from './components/StartupCard.jsx';

const INITIAL_FILTERS = {
  domain: 'all',
  search: '',
  businessStage: 'all',
  angelXAlumni: false,
  status: 'all',
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export default function App() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [startups, setStartups] = useState([]);
  const [meta, setMeta] = useState({
    totalActive: 0,
    totalAll: 0,
    filteredCount: 0,
    alumniCount: 0,
    availableDomains: [],
    availableStages: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchStartups = useCallback(async (activeFilters, signal) => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      params.set('status', activeFilters.status || 'all');
      if (activeFilters.domain && activeFilters.domain !== 'all') {
        params.set('domain', activeFilters.domain);
      }
      if (activeFilters.search.trim()) {
        params.set('search', activeFilters.search.trim());
      }
      if (activeFilters.businessStage && activeFilters.businessStage !== 'all') {
        params.set('businessStage', activeFilters.businessStage);
      }
      if (activeFilters.angelXAlumni) {
        params.set('angelXAlumni', 'true');
      }

      const response = await fetch(`${API_BASE}/api/startups?${params.toString()}`, {
        signal,
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const data = await response.json();
      setStartups(data.startups || []);
      if (data.meta) {
        setMeta(data.meta);
      }
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError('Unable to load the startup directory right now. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounce search input slightly while keeping clearing instant
  useEffect(() => {
    if (searchInput === filters.search) return;

    if (searchInput === '') {
      setFilters((prev) => ({ ...prev, search: '' }));
      return;
    }

    const timer = setTimeout(() => {
      setFilters((prev) => ({ ...prev, search: searchInput }));
    }, 220);

    return () => clearTimeout(timer);
  }, [searchInput, filters.search]);

  useEffect(() => {
    const controller = new AbortController();
    fetchStartups(filters, controller.signal);
    return () => controller.abort();
  }, [filters, fetchStartups]);

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleApplySearchNow = () => {
    setFilters((prev) => ({ ...prev, search: searchInput }));
  };

  const handleReset = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="container site-header__inner">
          <div className="brand-block">
            <h1 className="brand-title">Startup Directory</h1>
            <p className="brand-subtitle">
              Discover technology ventures, innovators, and Angel X alumni building across Sri Lanka
              with{' '}
              <a
                href="https://www.trace.lk"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-link"
              >
                TRACE Sri Lanka
              </a>
              .
            </p>
          </div>

          <div className="header-stats" aria-label="Ecosystem summary">
            <div className="stat-pill">
              <span className="stat-pill__value">{meta.totalAll || '—'}</span>
              <span className="stat-pill__label">Startups</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill__value">{meta.availableDomains?.length || '—'}</span>
              <span className="stat-pill__label">Domains</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill__value">{meta.alumniCount || '—'}</span>
              <span className="stat-pill__label">Angel X Alumni</span>
            </div>
          </div>
        </div>
      </header>

      <main className="container main-content">
        <FilterBar
          filters={filters}
          searchInput={searchInput}
          onFilterChange={handleFilterChange}
          onSearchChange={setSearchInput}
          onSearchSubmit={handleApplySearchNow}
          onReset={handleReset}
          availableDomains={meta.availableDomains || []}
          availableStages={meta.availableStages || []}
          resultCount={startups.length}
          loading={loading}
        />

        {error ? (
          <div className="state-panel state-panel--error" role="alert">
            <p>{error}</p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => fetchStartups(filters)}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : loading ? (
          <div className="startup-grid" aria-busy="true" aria-label="Loading startups">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="startup-card startup-card--skeleton" />
            ))}
          </div>
        ) : startups.length === 0 ? (
          <div className="state-panel">
            <h2>No startups match your current filters</h2>
            <p>
              Try broadening your domain selection, clearing the search term, or resetting filters.
            </p>
            <button type="button" className="btn btn--primary" onClick={handleReset}>
              Reset all filters
            </button>
          </div>
        ) : (
          <div className="startup-grid">
            {startups.map((startup) => (
              <StartupCard key={startup.id} startup={startup} />
            ))}
          </div>
        )}
      </main>

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <p>
            TRACE Sri Lanka Startup Ecosystem Showcase — Inquiries are routed directly through{' '}
            <a
              href={import.meta.env.VITE_TRACE_CONTACT_URL || 'https://www.trace.lk/contact'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              trace.lk/contact
            </a>
            .
          </p>
        </div>
      </footer>
    </div>
  );
}
