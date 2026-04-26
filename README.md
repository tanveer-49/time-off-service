# Time-Off Microservice - ExampleHR Assessment

This microservice manages employee time-off requests and maintains balance integrity by syncing with an external HCM (Source of Truth).

Quick Start (GitHub Codespaces)

1. Install Dependencies:
  use this command to install dependencies
    npm install

2. Build the Project:
  use this command to build the project
    npm run build

Run Tests (Evaluation Criteria):
  Run all tests: npm run test
  Check coverage: npm run test:cov

4. Start the Application:
  use this command to start the application
    npm run start

**Features Implemented**
  Defensive Logic: Local balance validation in SQLite before calling HCM API.
  Two-Way Sync: Real-time request handling and Batch Reconciliation for HCM balance "corpus".
  Multi-Dimension: Balances tracked per-employee and per-location.
  Mocking: Includes a full Mock HCM controller for testing.

**Project Structure**
  src/api: Controllers and Services for time-off logic.
  src/domain: Database entities for Balances and Requests.
  src/infrastructure: HCM Client and Mock HCM server.
  src/sync: Batch reconciliation service.

**Documentation**
  Detailed analysis and architectural decisions can be found in the TRD.md file.