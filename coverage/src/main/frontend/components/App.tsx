/*-
 * #%L
 * Camunda Process Test Coverage Sonar Plugin
 * %%
 * Copyright (C) 2019 - 2024 Camunda
 * %%
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 * #L%
 */
import { useMemo } from "preact/hooks";
import CoverageReport from "./CoverageReport";
import type { Report } from "../api/api";

const empty: Report = { schemaVersion: 1, models: [], suites: [], missingModels: [] };
const App = () => {
    const modelParam = useMemo(() => new URLSearchParams(location.search).get('model'), []);
    const data = useMemo(() => {
        const text = document.getElementById('coverage-data')?.textContent ?? '';
        return text.trim().startsWith('{{') ? empty : JSON.parse(text) as Report;
    }, []);
    return <CoverageReport coverageData={data} colors={{ green: 0.9, yellow: 0.5 }} modelParam={modelParam} onModelChange={key => {
        const url = new URL(location.href);
        if (key) url.searchParams.set('model', key);
        else url.searchParams.delete('model');
        history.replaceState(null, '', url);
    }} />;
};
export default App;
