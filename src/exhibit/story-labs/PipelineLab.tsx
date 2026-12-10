import { useState } from 'react';
import pipelineRaw from '../../data/learn-pipeline.json';
import { MarginChart } from '../../charts/Charts';
import { ALL_CHECKS, runPipeline, type Enabled } from '../../lib/pipeline';
import type { LearnPipelineModule } from '../../types';
import { LabHead, LabStatus } from './shared';

const data = pipelineRaw as unknown as LearnPipelineModule;
const file = data.files[0]!;

/** Turn the out-of-range check off and the bad power reading is allowed to move the chart. */
export function PipelineLab() {
  const [rejectRange, setRejectRange] = useState(true);
  const enabled: Enabled = rejectRange ? ALL_CHECKS : { ...ALL_CHECKS, range: false };
  const result = runPipeline([file], {
    expected: data.expected,
    requiredOsnrDb: data.requiredOsnrDb,
    enabled,
  });

  return (
    <div className="lab lab--pipeline">
      <LabHead
        name="OSNR margin"
        madeUp="The readings and the shelf names are invented. 18 dB is the modeled OSNR a channel needs here, not a Ciena mask."
      />
      <label className="lab-check">
        <input type="checkbox" checked={rejectRange} onChange={() => setRejectRange((value) => !value)} />
        <span>Reject out-of-range readings</span>
      </label>
      <MarginChart report={result.report} readings={result.passed} requiredOsnrDb={data.requiredOsnrDb} />
      <table className="lab-table">
        <caption>
          {file.name}. Blank OSNR and the repeated id are still rejected. The 45 dBm row is the one this switch lets
          through.
        </caption>
        <thead>
          <tr>
            <th scope="col">Line</th>
            <th scope="col">Reading</th>
            <th scope="col">Check</th>
          </tr>
        </thead>
        <tbody>
          {file.lines.map((cells, index) => {
            const line = index + 2;
            const rejected = result.rejected.find((row) => row.line === line);
            return (
              <tr key={line} className={rejected ? 'is-bad' : undefined}>
                <td>{line}</td>
                <td>{cells.join(', ')}</td>
                <td>{rejected ? rejected.reason : 'kept'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <LabStatus>
        {rejectRange
          ? `${result.rejected.length} rows rejected. The chart uses only the rows that passed.`
          : `Range check off. ${result.rejected.length} rows still fail other checks. A 45 dBm reading can now set a channel’s received power.`}
      </LabStatus>
    </div>
  );
}
