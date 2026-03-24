# QC Autopilot Previewer

## Project Overview

Reversing the relationship between "the inspected" and "the inspector": input department historical quality control data, the system plays the role of a surprise inspector, simulates the review process, predicts which departments/clauses will "fail", and generates a proactive rectification recommendation list—transforming passive inspection preparation into active improvement.

## Core Features

- **Department Profiling**: Based on historical QC data, automatically identify weak clauses and risk patterns in departments
- **Simulated Surprise Inspection**: LLM acts as inspector, evaluating department risk levels clause by clause
- **Rectification Recommendation Generation**: Generate specific actionable rectification suggestions for high-risk clauses
- **Multi-dimensional Reporting**: Generate department preview reports, hospital-wide risk heatmaps, and rectification priority lists

## Tech Stack

- Node.js / TypeScript CLI Tool
- Supports Claude API compatible interfaces

## Quick Start (5 Steps to Complete First Preview)

### Step 1: Install Dependencies

```bash
cd qc-autopilot-previewer
npm install
```

### Step 2: Configure API Key

```bash
cp .env.example .env
```

Edit the `.env` file and add your Claude API Key:

```bash
LLM_API_KEY=sk-ant-api03-your-key-here
LLM_BASE_URL=https://api.anthropic.com  # Optional, defaults to official API
LLM_MODEL=claude-3-5-sonnet  # Optional
```

> No API Key? Apply at [Anthropic Console](https://console.anthropic.com/).

### Step 3: Prepare Data Files

Prepare the following three data files (refer to examples in the `data/` directory):

| File | Required | Description |
|------|----------|-------------|
| Department Data CSV | Yes | Contains department basic info, operational metrics |
| QC Records CSV | Yes | Historical QC inspection records |
| Review Standards | Yes | Markdown or JSON format clauses |

See the "Data Format Specification" section below for detailed format instructions.

### Step 4: Run Preview

**Method 1: Use Sample Data (Recommended for First Experience)**

```bash
npm start -- --dry-run --dept-data data/sample-depts.csv --qc-records data/sample-qc-records.csv --standards data/sample-standards.md
```

**Method 2: Use Real Data**

```bash
npm start -- \
  --dept-data data/your-depts.csv \
  --qc-records data/your-qc-records.csv \
  --standards data/your-standards.md \
  --output output/
```

**Method 3: Specify Model and Concurrency**

```bash
npm start -- \
  --dept-data data/sample-depts.csv \
  --qc-records data/sample-qc-records.csv \
  --standards data/sample-standards.md \
  --model claude-3-opus \
  --maxConcurrent 3
```

### Step 5: View Report

After preview completes, reports are saved in the `output/` directory:

```bash
# View latest reports
ls -la output/

# Preview report content
cat output/qc-report-*.md
```

### Sample Output

```
$ node dist/index.js --dry-run --dept-data data/sample-depts.csv --qc-records data/sample-qc-records.csv --standards data/sample-standards.md

Warning: LLM_API_KEY environment variable is not set
Warning: LLM_API_KEY environment variable is not set

╔═══════════════════════════════════════════════════════════╗
║         QC Autopilot Previewer v1.0.0                    ║
║    QC Autopilot Previewer - Surprise Inspection Simulator ║
╚═══════════════════════════════════════════════════════════╝

⚠️  Running in dry-run mode (no real API calls)

- 📂 Loading department data...
✔ Loaded 5 department records
- 📂 Loading QC records...
✔ Loaded 22 QC records
- 📂 Loading review standards...
✔ Loaded 23 review clauses
- 🏗️  Building department profiles...
✔ Completed profile building for 5 departments

🔍 Starting surprise inspection...

-   Inspecting Emergency Department...
✔ Emergency Department: Completed 23 inspections
-   Inspecting ICU...
✔ ICU: Completed 23 inspections
-   Inspecting Cardiology...
✔ Cardiology: Completed 23 inspections
-   Inspecting Orthopedics...
✔ Orthopedics: Completed 23 inspections
-   Inspecting Pediatrics...
✔ Pediatrics: Completed 23 inspections

✅ Inspection complete: 115 inspection results total

- 📝 Generating rectification recommendations...
✔ Generated 78 rectification recommendations
- 📄 Generating report...
✔ Report saved

╔═══════════════════════════════════════════════════════════╗
║                      Preview Results Summary             ║
╠═══════════════════════════════════════════════════════════╣
║  Department Risk Distribution:                            ║
║    🔴 High Risk: 0    departments                        ║
║    🟡 Medium Risk: 0  departments                        ║
║    🟢 Low Risk: 5     departments                        ║
║                                                           ║
║  Rectification Recommendation Statistics:                  ║
║    🔴 P0 Urgent: 0    items                             ║
║    🟡 P1 Priority: 18 items                             ║
║    🟢 P2 Routine: 60  items                             ║
╚═══════════════════════════════════════════════════════════╝

📁 Reports saved to: output/
✨ Preview complete!
```

## Data Format Specification

### Department Data CSV (sample-depts.csv)

The department data file contains basic department information, operational metrics, and staffing. Field specifications:

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| dept_code | string | Yes | Department unique identifier (alphanumeric recommended) | `DEPT001` |
| dept_name | string | Yes | Department name | `Internal Medicine` |
| dept_type | string | Yes | Department type: `clinical`, `medical-tech`, `nursing`, `administrative`, `logistics` | `clinical` |
| bed_count | number | Yes | Actual open beds | `50` |
| staff_count | number | Yes | Number of employees | `25` |
| annual_outpatient_visits | number | Yes | Annual outpatient volume (visits) | `50000` |
| annual_discharged_patients | number | Yes | Annual discharged patients | `2000` |
| average_length_of_stay | number | Yes | Average length of stay (days) | `8.5` |
| bed_utilization_rate | number | Yes | Bed utilization rate (%), recommended 85-93% | `92.5` |
| director | string | No | Department director name | `Zhang San` |
| head_nurse | string | No | Head nurse name | `Li Si` |
| established_year | number | No | Year department was established | `2010` |
| remark | string | No | Remarks | `Key Specialty` |

**Sample CSV Content:**

```csv
dept_code,dept_name,dept_type,bed_count,staff_count,annual_outpatient_visits,annual_discharged_patients,average_length_of_stay,bed_utilization_rate,director,head_nurse,established_year
DEPT001,Internal Medicine,clinical,50,25,50000,2000,8.5,92.5,Zhang San,Li Si,2010
DEPT002,Surgery,clinical,60,30,45000,2500,9.2,95.8,Wang Wu,Zhao Liu,2008
DEPT003,Pediatrics,clinical,40,20,60000,1800,6.5,88.3,Sun Qi,Zhou Ba,2012
```

### QC Records CSV (sample-qc-records.csv)

The QC records file contains detailed results of each QC inspection. Field specifications:

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| record_id | string | Yes | Record unique identifier | `REC001` |
| dept_code | string | Yes | Department code (must match department data) | `DEPT001` |
| clause_id | string | Yes | Clause ID (must match review standards) | `C001` |
| clause_name | string | Yes | Clause name | `Critical Value Reporting System` |
| inspection_date | string | Yes | Inspection date, format YYYY-MM-DD | `2024-03-15` |
| inspection_type | string | Yes | Inspection type: `monthly`, `quarterly`, `annual`, `surprise`, `special` | `quarterly` |
| score | number | Yes | Score (0-100) | `85` |
| full_score | number | Yes | Full score | `100` |
| deduction | number | Yes | Deduction (full_score - score) | `15` |
| deduction_reason | string | No | Deduction reason description | `Critical value not handled within 15 minutes` |
| inspector | string | No | Inspector name | `QC Department` |
| remediation_status | string | Yes | Remediation status: `remediated`, `in-progress`, `not-remediated` | `remediated` |
| remediation_deadline | string | No | Remediation deadline, format YYYY-MM-DD | `2024-04-15` |

**Sample CSV Content:**

```csv
record_id,dept_code,clause_id,clause_name,inspection_date,inspection_type,score,full_score,deduction,deduction_reason,inspector,remediation_status,remediation_deadline
REC001,DEPT001,C001,Critical Value Reporting System,2024-03-15,quarterly,85,100,15,Critical value not handled within 15 minutes,QC Department,remediated,2024-04-15
REC002,DEPT001,C003,Infection Control Measures,2024-03-15,quarterly,78,100,22,Hand hygiene compliance below 85%,Infection Control,In Progress,2024-04-20
REC003,DEPT002,C002,Emergency Triage Process,2024-03-16,monthly,92,100,8,Triage records incomplete,Nursing Department,remediated,2024-03-25
```

### Review Standards Format Specification

Review standards support both Markdown and JSON formats.

#### Markdown Format

Each clause uses `###` heading, containing the following structured fields:

```markdown
### C001 Critical Value Reporting System

**Clause ID**: C001
**Clause Name**: Critical Value Reporting System
**Category**: Policy Management
**Weight**: 15
**Inspection Method**: Data Extraction, Comprehensive Judgment
**Applicable Departments**: Clinical
**Legal Basis**: "Medical Quality Management Measures", "Hospital Grade Review Standards"

**Clause Content**:
Establish a critical value reporting system, defining the scope, reporting process and time requirements for critical values. When critical values appear, the testing/inspection department shall immediately notify the clinical department, and the clinical department shall handle and record the case within the specified time after receiving the report.

**Common Deduction Points**:
- Unclear or outdated critical value definitions
- Reporting exceeds specified time limits (inspection department should notify within 5 minutes, clinical department should handle within 15 minutes)
- Incomplete or missing critical value handling records
- Failure to regularly analyze critical value reporting situations
```

**Required Fields:**
- Clause ID (`**Clause ID**:` or `**Clause Number**:`)
- Clause Name (`**Clause Name**:`)
- Clause Content (`**Clause Content**:`)
- Category (`**Category**:`): Optional values see type definition
- Weight (`**Weight**:`): Number, higher weight means more important clause

**Optional Fields:**
- Inspection Method (`**Inspection Method**:`)
- Applicable Departments (`**Applicable Departments**:`)
- Legal Basis (`**Legal Basis**:`)
- Common Deduction Points (`**Common Deduction Points**:`)

#### JSON Format

```json
{
  "id": "C001",
  "code": "C001",
  "name": "Critical Value Reporting System",
  "content": "Establish a critical value reporting system...",
  "category": "Policy Management",
  "weight": 15,
  "commonDeductionPoints": [
    "Unclear or outdated critical value definitions",
    "Reporting exceeds specified time limits"
  ],
  "inspectionMethod": "Data Extraction, Comprehensive Judgment",
  "applicableDeptTypes": ["clinical"],
  "legalBasis": "\"Medical Quality Management Measures\""
}
```

### Data File Preparation Checklist

Before running the preview, confirm that data files meet the following conditions:

- [ ] Department CSV contains all departments to be inspected, with unique dept_code
- [ ] QC records CSV dept_code matches department data
- [ ] QC records CSV clause_id matches review standards
- [ ] Date format is unified as YYYY-MM-DD
- [ ] CSV files have no extra blank lines or format errors
- [ ] Review standards contain at least 1 clause

## Report Interpretation Guide

After preview completes, the system generates Markdown format preview reports in the `output/` directory. The report contains the following core sections:

### 1. Executive Summary

At the beginning of the report, provides a quick overview of the hospital's overall situation:

```
## Executive Summary

This report simulated surprise inspections for 5 departments, covering 20 review clauses.

### Risk Overview
- 🔴 High Risk Departments: 2 (Internal Medicine, Surgery)
- 🟡 Medium Risk Departments: 1 (Pediatrics)
- 🟢 Low Risk Departments: 2 (Emergency, ICU)

### Recommended Priority Rectification Areas
1. Infection Control Measures (2 departments at risk)
2. Antibiotic Use (1 department at risk)
3. Critical Value Reporting System (1 department at risk)
```

### 2. Department Profile

Detailed profile for each department, containing:

- **Overall Risk Score**: 0-100, higher is better
- **Risk Level**: High/Medium/Low
- **Weak Clauses**: List of highest-risk clauses for that department
- **Risk Pattern**: Such as "Continuous Decline", "Occasional Anomaly", "Sudden Deterioration"
- **Historical Performance Trend**: Rising/Stable/Declining

```
### Internal Medicine (DEPT001)

| Metric | Value |
|--------|-------|
| Overall Risk Score | 35 |
| Risk Level | 🔴 High Risk |
| Number of Weak Clauses | 5 |
| Remediation Completion Rate | 62% |

**Risk Pattern**: Continuous Decline
**Historical Trend**: Declining

**Weak Clauses**:
| Clause | Risk Score | Trend |
|--------|------------|-------|
| C003 Infection Control Measures | 85 | Worsening |
| C007 Antibiotic Use | 78 | Stable |
| C001 Critical Value Reporting | 72 | Worsening |
```

### 3. Clause Audit Results

Inspection results for each department on each clause, containing:

- **Pass Probability**: Estimated likelihood of passing the clause
- **Estimated Score**: Estimated score based on historical data
- **Key Risk Points**: Most likely problem areas
- **Risk Reason Analysis**: Why judged as high risk

```
### Clause Audit Results Details

| Clause | Department | Pass Probability | Estimated Score | Risk Level | Key Risk Points |
|--------|-----------|-----------------|-----------------|------------|-----------------|
| C001 Critical Value Reporting | Internal Medicine | 45% | 72 | 🔴 High | Report timeout, low hand hygiene compliance |
| C003 Infection Control | Internal Medicine | 35% | 65 | 🔴 High | High VAP rate, CRBSI exceeds standard |
```

### 4. Rectification Recommendation List

Rectification recommendations for high-risk clauses, containing:

- **Problem Description**: What the specific problem is
- **Rectification Recommendation**: How to improve
- **Priority**: P0 (Immediate) / P1 (Urgent) / P2 (Planned)
- **Estimated Rectification Cycle**: Number of days needed

```
## Rectification Recommendation List

### P0 - Immediate Rectification (High Risk)

#### 1. C003 Infection Control - Internal Medicine

**Problem Description**:
QC inspection scores for infection control have declined consistently over the past 3 months, hand hygiene compliance is below the 85% standard, and multi-drug resistant organism infection control measures are not adequately implemented.

**Rectification Recommendations**:
1. Conduct special hand hygiene training, targeting compliance improvement to above 90%
2. Improve multi-drug resistant organism infection control SOP, clarify isolation measures
3. Conduct weekly self-inspection on infection control, establish issue tracking records
4. Request on-site guidance from the Infection Control Department

**Estimated Cycle**: 7 days
**Responsible Departments**: Internal Medicine, Infection Control
**Rectification Target**: Next inspection score ≥90
```

### 5. Hospital-wide Risk Heatmap

Department × Clause risk matrix, visually showing hospital-wide weak areas:

```
## Hospital-wide Risk Heatmap

| Clause | Internal Medicine | Surgery | Pediatrics | Emergency | ICU |
|--------|------------------|---------|------------|-----------|-----|
| C001 Critical Value Reporting | 🔴 | 🟡 | 🟢 | 🟢 | 🟢 |
| C003 Infection Control | 🔴 | 🔴 | 🟡 | 🟢 | 🟡 |
| C007 Antibiotic Use | 🔴 | 🟡 | 🟢 | 🟢 | 🟢 |

Legend: 🔴 High Risk  🟡 Medium Risk  🟢 Low Risk
```

### Report Reading Guide

1. **Check Executive Summary First**: Quickly understand the overall hospital situation
2. **Then Check Heatmap**: Find common and individual problems across the hospital
3. **Focus on P0 Recommendations**: Prioritize handling high-risk departments and high-risk clauses
4. **Develop Rectification Plan**: Create rectification plans based on priority and cycle
5. **Re-inspection Comparison**: Run preview again after rectification to compare improvement

### Risk Level Description

| Level | Symbol | Meaning | Action Recommendation |
|-------|--------|---------|----------------------|
| High Risk | 🔴 | Single clause estimated pass rate < 60% | Rectify immediately, requires department director's personal supervision |
| Medium Risk | 🟡 | Single clause estimated pass rate 60-80% | Rectify urgently, include in department monthly plan |
| Low Risk | 🟢 | Single clause estimated pass rate ≥ 80% | Maintain continuously, conduct regular self-inspection |

### Rectification Priority Description

| Priority | Description | Rectification Cycle | Applicable Scenario |
|----------|-------------|--------------------|--------------------|
| P0 | Immediate rectification | ≤7 days | High-risk clauses, serious deductions, impacts review |
| P1 | Urgent rectification | ≤30 days | Medium-risk clauses, systemic problems |
| P2 | Planned rectification | ≤90 days | Low-risk clauses, continuous improvement |

### Disclaimer

This report is generated based on historical data and LLM simulation analysis, **for reference only**. Actual review results are subject to official inspection. The system is an auxiliary tool and cannot replace human judgment and professional decision-making.

**Recommendations:**
- Risk assessments in the report should be verified against actual situations
- Rectification measures should be adjusted according to specific hospital conditions
- Important decisions should consult relevant experts or competent authorities

## Frequently Asked Questions (FAQ)

### Data Preparation

**Q: How to obtain historical department QC data?**
A: Can be exported from the following systems:
   - QC management module of hospital HIS system
   - Hospital QC system or single-disease management system
   - Medical record information system (QC indicators on medical record front page)
   - Infection monitoring system (infection-related indicators)
   - Special inspection records from the Nursing Department

**Q: Where to get review standards?**
A: Common sources include:
   - Hospital grade review standards (Grade 2/Grade 3 hospital review standards)
   - Performance evaluation standards for Grade 3 public hospitals
   - Various specialty QC standards published by the National Health Commission
   - Provincial implementation rules for hospital grade review standards
   - JCI certification standards (if applicable)

**Q: Will insufficient data affect analysis results?**
A: It is recommended that each department has at least 3-6 historical QC records; more data yields more accurate analysis. If there is no historical data, the system will evaluate based on the clause's inherent difficulty and the department's basic information.

**Q: Are the fields in department data required?**
A: Most fields are required (see "Data Format Specification" table above). Fields marked "No" do not affect analysis, but completing them provides more accurate profiling.

### Usage Questions

**Q: What is dry-run mode?**
A: Does not call the real LLM API, uses built-in simulated data to verify the process. Suitable for:
   - First-time experience of tool functionality
   - Testing if data format is correct
   - Debugging and troubleshooting
   - Trial use without an API Key

**Q: What to do if API call fails?**
A: Check the following:
   - Is `LLM_API_KEY` in `.env` file correct?
   - Does the API Key have balance or is it expired?
   - Can the network access Anthropic API?
   - Try adding `--verbose` flag to see detailed error information

**Q: How to improve analysis speed?**
A: You can use the following methods:
   - Use `--maxConcurrent 3` or higher concurrency
   - Reduce the number of departments analyzed
   - Reduce the number of review standard clauses
   - Use faster models (e.g., claude-3-5-sonnet instead of claude-3-opus)

**Q: Which LLM models are supported?**
A: All Claude series models are supported, including:
   - claude-3-opus (most powerful, suitable for complex analysis)
   - claude-3-5-sonnet (best value, recommended)
   - claude-3-haiku (fastest, suitable for simple scenarios)
   Also supports third-party compatible APIs (e.g., YourKit, MiniMax, etc.).

**Q: Can reports be exported to other formats?**
A: Currently supports Markdown format output to `output/` directory. Can be converted to PDF (using Pandoc), Word, or HTML format.

**Q: How to handle analysis interruption?**
A: The system does not have checkpoint resume functionality. Recommendations:
   - Reduce the number of departments analyzed each time
   - Ensure stable network connection
   - Can re-run after interruption; the system will regenerate the complete report

### Result Interpretation

**Q: How is the risk score calculated?**
A: The system comprehensively considers the following factors:
   - Historical score trends for this department and clause
   - Deduction frequency and magnitude
   - Comparison with similar type departments
   - The clause's inherent weight
   - LLM judgment based on clause content and department profile

**Q: Are rectification recommendations reliable?**
A: Rectification recommendations are generated by LLM based on clause content, deduction reasons, and department characteristics; actual implementability needs to be judged based on actual conditions. Recommendations are for reference; actual rectification plans should consult relevant experts.

**Q: What does "Simulated Surprise Inspection" in the report mean?**
A: The system plays the role of a surprise inspector, simulating the perspective of review experts, conducting "pre-inspection" of each department based on historical data and clause requirements. The purpose is to discover problems in advance and rectify proactively, rather than passively preparing for inspections.

### Technical Questions

**Q: What to do if "Cannot find module" error appears?**
A: Run `npm install` to ensure all dependencies are installed. If it still errors, try deleting `node_modules` and `package-lock.json`, then run `npm install` again.

**Q: What to do if TypeScript compilation errors occur?**
A: Ensure TypeScript is installed: `npm install -D typescript`. Then run `npm run build` to compile. If there are type errors, the error message will indicate the file and line number.

**Q: How to view detailed logs?**
A: Use the `--verbose` flag to see more detailed output, including API calls, parsing process, etc.

**Q: Can it be deployed locally without using cloud API?**
A: Can connect to locally deployed compatible APIs (e.g., vLLM, Ollama, etc.), modify `LLM_BASE_URL` in `.env` to point to the local service address.

### Customization

**Q: Can I customize review standards?**
A: Yes. Just write Markdown or JSON files according to the format requirements. You can develop special standards for your hospital's own review system, specialty characteristics, or specific issues.

**Q: How to add more department types?**
A: Edit the `DeptType` type definition in `src/types.ts`, then recompile.

**Q: Can it be integrated into existing systems?**
A: Yes, can be used as an independent CLI tool, or called via Node.js API. Check the `main()` function in `src/index.ts` for the program entry point.

## Project Structure

```
qc-autopilot-previewer/
├── src/
│   ├── index.ts              # CLI entry point
│   ├── types.ts              # Type definitions
│   ├── dataParser.ts         # CSV data parser
│   ├── clauseParser.ts       # Review standards parser
│   ├── deptProfiler.ts       # Department profile builder
│   ├── llmClient.ts          # LLM API wrapper
│   ├── autopilotEngine.ts    # Autopilot review engine
│   ├── remediationGenerator.ts # Rectification recommendation generator
│   └── reportGen.ts          # Report generator
├── __tests__/                # Unit and integration tests
│   ├── dataParser.test.ts
│   ├── deptProfiler.test.ts
│   ├── clauseParser.test.ts
│   ├── integration.test.ts
│   └── cliRobustness.test.ts
├── data/                     # Sample data
│   ├── sample-depts.csv
│   ├── sample-qc-records.csv
│   └── sample-standards.md
├── output/                   # Generated reports directory
├── __mocks__/               # Jest mock files
├── .env.example              # Environment variable configuration example
├── .gitignore
├── jest.config.js            # Jest test configuration
├── jest.setup.js             # Jest setup configuration
├── package.json
├── tsconfig.json
├── README.md
└── buymeacoffee.png         # Donation image
```
