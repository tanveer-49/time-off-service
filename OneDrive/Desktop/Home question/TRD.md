Technical Requirement Document (TRD) - Time-Off Microservice1. 
1. Product Context & Problem Statement
    ExampleHR serves as the primary interface for employees to request time off, but the HCM system remains the absolute "Source of Truth". The core challenge is maintaining balance integrity across two systems, especially when HCM balances change independently (e.g., work anniversaries).
2. Proposed Solution: The Shadow Ledger
    To ensure "instant feedback" for employees while respecting the HCM's authority, we implemented a Shadow Ledger system.
        Local Defensive Validation: Every request is first validated against a local SQLite database to prevent over-drafting before even hitting the HCM API.
        Two-Way Synchronization: * Real-time: Outbound requests are sent to the HCM API immediately.
        Batch Reconciliation: A background process consumes the HCM "corpus" to overwrite local balances and fix any drift.
        Dimensions: Balances are strictly managed per-employee and per-location.
3. Engineering Challenges & Analysis
    Challenge A: The "Race Condition" during Anniversary Refresh
        Problem: If an HCM refresh happens exactly when a user is mid-request.
        Solution: We use a transactional approach where the local balance is "reserved" until the HCM confirms success or failure.
    Challenge B: Unreliable HCM Guards
        Problem: HCM might not always block insufficient balances.
        Solution: Our microservice acts as a defensive shield by performing its own logic checks before forwarding requests.
4. Alternatives Considered
    Stateless Proxy:
         Pros: No sync issues.
         Cons: Very slow user experience and complete failure if HCM is offline. Rejected to meet the "instant feedback" requirement.
    Event Sourcing: 
         Pros: Perfect audit trail.
         Cons: High complexity for the current scope. Rejected in favor of a simpler Transactional Ledger.
5. Testing Strategy
    Given the Agentic Development approach, rigor is placed on automated testing:
        E2E Tests: Covering the full lifecycle of a request from ExampleHR to the Mock HCM.
        Sync Tests: Verifying that the Batch endpoint correctly updates the "Source of Truth" in the local database.
        Edge Cases: Testing insufficient balances and HCM API failures.