import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const USERNAME = 'di7xu';
const PORTFOLIO_API = 'https://di7xu.vercel.app/api/portfolio';
const CONTRIB_API = `https://github-contributions-api.jogruber.de/v4/${USERNAME}?y=last`;

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeMdCell(str) {
  return String(str ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function buildActivitySvg(contribData) {
  const allDays = Array.isArray(contribData?.contributions) ? contribData.contributions : [];
  const last30 = allDays.slice(-30);
  const totalLastYear = contribData?.total?.lastYear ?? last30.reduce((s, d) => s + (d.count || 0), 0);
  const last30Sum = last30.reduce((s, d) => s + (d.count || 0), 0);
  const todayCount = last30.length ? last30[last30.length - 1].count : 0;
  const maxCount = Math.max(1, ...last30.map((d) => d.count || 0));
  const peakDay = last30.reduce(
    (best, d) => ((d.count || 0) > (best.count || 0) ? d : best),
    { date: '-', count: 0 },
  );

  const W = 900;
  const H = 260;
  const padL = 54;
  const padR = 32;
  const padT = 68;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const baseY = padT + plotH;

  const points = last30.map((d, i) => {
    const x = padL + (last30.length > 1 ? (i / (last30.length - 1)) * plotW : plotW / 2);
    const y = baseY - ((d.count || 0) / maxCount) * (plotH - 8);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), count: d.count || 0, date: d.date };
  });

  // Smooth cubic bezier path
  let linePath = '';
  if (points.length > 0) {
    linePath = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const curr = points[i];
      const cx = Number(((prev.x + curr.x) / 2).toFixed(1));
      linePath += ` C ${cx} ${prev.y}, ${cx} ${curr.y}, ${curr.x} ${curr.y}`;
    }
  }
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x} ${baseY} L ${points[0].x} ${baseY} Z`
      : '';

  const gridLines = [0, 0.5, 1]
    .map((ratio) => {
      const y = Number((baseY - ratio * (plotH - 8)).toFixed(1));
      const val = Math.round(ratio * maxCount);
      return [
        `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#1e293b" stroke-width="1" stroke-dasharray="4 4"/>`,
        `<text x="${padL - 10}" y="${y + 4}" text-anchor="end" font-family="Courier New,Consolas,monospace" font-size="11" fill="#64748b">${val}</text>`,
      ].join('');
    })
    .join('\n    ');

  const labelIndices = [0, 7, 14, 21, Math.max(0, points.length - 1)];
  const xLabels = [...new Set(labelIndices)]
    .filter((idx) => points[idx])
    .map((idx) => {
      const p = points[idx];
      const shortDate = p.date.slice(5);
      return `<text x="${p.x}" y="${H - 16}" text-anchor="middle" font-family="Courier New,Consolas,monospace" font-size="11" fill="#64748b">${escapeXml(shortDate)}</text>`;
    })
    .join('\n    ');

  const dots = points
    .filter((p) => p.count > 0)
    .map((p) => {
      const isPeak = p.date === peakDay.date && p.count > 0;
      const fill = isPeak ? '#34d399' : '#38bdf8';
      const r = isPeak ? 4.5 : 3;
      return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${fill}" stroke="#060a13" stroke-width="1.5"/>`;
    })
    .join('\n    ');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#6366f1" stop-opacity="0.45"/>
      <stop offset="0.6" stop-color="#38bdf8" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#060a13" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#818cf8"/>
      <stop offset="0.55" stop-color="#38bdf8"/>
      <stop offset="1" stop-color="#34d399"/>
    </linearGradient>
    <filter id="glowLine" x="-10%" y="-20%" width="120%" height="140%">
      <feGaussianBlur stdDeviation="2.5" result="b"/>
      <feMerge>
        <feMergeNode in="b"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="#060a13" stroke="#1e293b" stroke-width="1.5"/>

  <text x="24" y="30" font-family="Segoe UI,Ubuntu,Sans-Serif" font-weight="700" font-size="16" fill="#38bdf8">30-Day Contribution Wave (@${escapeXml(USERNAME)})</text>
  <text x="${W - 24}" y="30" text-anchor="end" font-family="Courier New,Consolas,monospace" font-size="12" fill="#94a3b8">Year: ${totalLastYear}  |  30d: ${last30Sum}  |  Today: ${todayCount}  |  Peak: ${peakDay.count}</text>

  <g>
    ${gridLines}
  </g>

  <path d="${areaPath}" fill="url(#areaGrad)"/>
  <path d="${linePath}" fill="none" stroke="url(#lineGrad)" stroke-width="2.6" stroke-linecap="round" filter="url(#glowLine)"/>
  <path d="${linePath}" pathLength="1000" fill="none" stroke="#e0f2fe" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="60 940" opacity="0.85">
    <animate attributeName="stroke-dashoffset" values="1000;0" dur="4.2s" repeatCount="indefinite"/>
  </path>

  <g>
    ${dots}
  </g>
  <g>
    ${xLabels}
  </g>
</svg>
`;
}

const GITHUB_REPOS_API = `https://api.github.com/users/${USERNAME}/repos?per_page=100&sort=updated`;

function buildProjectsTable(portfolioProjects, githubRepos) {
  const rows = [
    '| Project | Stack | What It Does | Links |',
    '| :--- | :--- | :--- | :--- |',
  ];
  const seenRepos = new Set();

  for (const p of portfolioProjects) {
    if (!p?.title || !p?.description) continue;
    // Skip non-software filler entries without a dedicated URL/repo
    const isGenericProfileLink = p.githubUrl === `https://github.com/${USERNAME}` && !p.link;
    if (isGenericProfileLink) continue;

    if (p.githubUrl) {
      seenRepos.add(p.githubUrl.toLowerCase().replace(/\/+$/, ''));
    }

    const links = [];
    if (p.link && p.link !== p.githubUrl) links.push(`[Live](${p.link})`);
    if (p.githubUrl && p.githubUrl !== `https://github.com/${USERNAME}`) {
      links.push(`[Code](${p.githubUrl})`);
    }
    if (p.downloadUrl) links.push(`[APK](${p.downloadUrl})`);
    if (links.length === 0) links.push(`[Portfolio](https://di7xu.vercel.app)`);

    rows.push(
      `| **${escapeMdCell(p.title)}** | ${escapeMdCell(p.technologies || p.category || '-')} | ${escapeMdCell(p.description)} | ${links.join(' · ')} |`,
    );
  }

  for (const repo of githubRepos) {
    if (!repo?.name || repo.fork || repo.name === USERNAME || repo.name === 'Portfolio') continue;
    const htmlUrl = (repo.html_url || '').toLowerCase().replace(/\/+$/, '');
    if (seenRepos.has(htmlUrl)) continue;
    seenRepos.add(htmlUrl);

    const stack = [repo.language, ...(Array.isArray(repo.topics) ? repo.topics.slice(0, 3) : [])]
      .filter(Boolean)
      .join(', ');
    const links = [];
    if (repo.homepage) links.push(`[Live](${repo.homepage})`);
    links.push(`[Code](${repo.html_url})`);

    rows.push(
      `| **${escapeMdCell(repo.name)}** | ${escapeMdCell(stack || 'Software')} | ${escapeMdCell(repo.description || 'Open-source project on GitHub.')} | ${links.join(' · ')} |`,
    );
  }

  return rows.join('\n');
}

async function main() {
  try {
    const contribRes = await fetch(CONTRIB_API, { signal: AbortSignal.timeout(10000) });
    if (contribRes.ok) {
      const contribData = await contribRes.json();
      const svg = buildActivitySvg(contribData);
      await fs.writeFile(path.join(ROOT, 'activity.svg'), svg, 'utf8');
      console.log(`Updated activity.svg (lastYear=${contribData?.total?.lastYear ?? '?'})`);
    } else {
      console.warn(`Contributions API returned ${contribRes.status}`);
    }
  } catch (err) {
    console.warn('Contributions sync skipped:', err.message);
  }

  try {
    const ghHeaders = { 'User-Agent': 'di7xu-profile-sync' };
    if (process.env.GITHUB_TOKEN) {
      ghHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    const [portRes, ghRes] = await Promise.all([
      fetch(PORTFOLIO_API, { signal: AbortSignal.timeout(10000) }),
      fetch(GITHUB_REPOS_API, {
        headers: ghHeaders,
        signal: AbortSignal.timeout(10000),
      }),
    ]);

    const portData = portRes.ok ? await portRes.json() : null;
    const ghRepos = ghRes.ok ? await ghRes.json() : [];
    const portfolioProjects = Array.isArray(portData?.portfolio?.projects)
      ? portData.portfolio.projects
      : [];

    if (portfolioProjects.length > 0 || (Array.isArray(ghRepos) && ghRepos.length > 0)) {
      const readmePath = path.join(ROOT, 'README.md');
      const readme = await fs.readFile(readmePath, 'utf8');
      const startTag = '<!-- PORTFOLIO_PROJECTS:START -->';
      const endTag = '<!-- PORTFOLIO_PROJECTS:END -->';
      const startIdx = readme.indexOf(startTag);
      const endIdx = readme.indexOf(endTag);
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        const table = buildProjectsTable(
          portfolioProjects,
          Array.isArray(ghRepos) ? ghRepos : [],
        );
        const updated =
          readme.slice(0, startIdx + startTag.length) +
          '\n' +
          table +
          '\n' +
          readme.slice(endIdx);
        await fs.writeFile(readmePath, updated, 'utf8');
        console.log(
          `Synced ${portfolioProjects.length} portfolio projects + ${Array.isArray(ghRepos) ? ghRepos.length : 0} GitHub repos`,
        );
      }
    }
  } catch (err) {
    console.warn('Portfolio/GitHub sync skipped:', err.message);
  }
}

main();
