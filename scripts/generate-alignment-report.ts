import fs from 'node:fs';
import path from 'node:path';
import {
  computeGeographicalAlignmentAudit,
  formatAlignmentReportMarkdown,
} from '../src/domain/geoAlignmentAudit';

const rootDir = path.resolve(process.cwd());
const reportPath = path.join(rootDir, '.planning', 'GEOGRAPHICAL_ALIGNMENT_REPORT.md');
const audit = computeGeographicalAlignmentAudit();
const markdown = formatAlignmentReportMarkdown(audit);

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, markdown, 'utf8');

console.log(
  `Wrote ${reportPath} (${audit.landmarks.length} landmarks, ${audit.buildings.totalPolygons} OSM building polygons, max urban error ${audit.maxUrbanLandmarkErrorMeters.toFixed(
    4
  )} m)`
);
