import { ExternalLink, Mail, Award, Layers } from 'lucide-react';
import { StartupLogo } from './StartupLogo.jsx';
import { buildTraceContactUrl } from '../utils/startupHelpers.js';

export function StartupCard({ startup }) {
  const {
    companyName,
    logo,
    domains = [],
    subDomains = [],
    businessStage,
    website,
    angelXAlumni,
    extra,
  } = startup;

  const contactUrl = buildTraceContactUrl(companyName);
  const extraEntries = extra ? Object.entries(extra) : [];

  return (
    <article className="startup-card">
      <div className="startup-card__header">
        <StartupLogo logo={logo} companyName={companyName} />
        <div className="startup-card__title-block">
          <h2 className="startup-card__name">{companyName}</h2>
          <div className="startup-card__meta-badges">
            {angelXAlumni && (
              <span className="meta-badge meta-badge--alumni">
                <Award size={12} aria-hidden="true" />
                <span>Angel X Alumni</span>
              </span>
            )}
            {businessStage && (
              <span className="meta-badge meta-badge--stage">
                <Layers size={12} aria-hidden="true" />
                <span>{businessStage}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="startup-card__domains">
        {domains.length > 0 ? (
          <>
            {domains.map((domain) => (
              <span key={domain} className="domain-tag">
                {domain}
              </span>
            ))}
            {subDomains.map((sub) => (
              <span key={sub} className="domain-tag domain-tag--sub">
                {sub}
              </span>
            ))}
          </>
        ) : (
          <span className="domain-tag domain-tag--muted">TRACE Ecosystem Member</span>
        )}
      </div>

      {extraEntries.length > 0 && (
        <dl className="startup-card__extra">
          {extraEntries.map(([key, item]) => (
            <div key={key} className="extra-item">
              <dt>{item.label}</dt>
              <dd>{Array.isArray(item.value) ? item.value.join(', ') : String(item.value)}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="startup-card__footer">
        <a
          href={contactUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-contact"
        >
          <Mail size={15} aria-hidden="true" />
          <span>Request More Details</span>
        </a>

        {website && (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-website"
            aria-label={`Visit ${companyName} website`}
            title={`Visit ${website}`}
          >
            <ExternalLink size={16} aria-hidden="true" />
            <span>Website</span>
          </a>
        )}
      </div>
    </article>
  );
}
