# CTI Guard — Baseline / Load Testing Suite

Node.js baseline load testing harness for CTI Guard, configured by default for **100 virtual users running continuously for 1 minute (60s)**, producing console metrics (RPS, Min/Avg/P95/Max latency) and a 4-sheet **Excel (`.xlsx`) analysis report**.

## Run Commands

```powershell
cd "D:\cyber threat system\load-tests"
npm install
```

### Full Baseline Load Test (100 Virtual Users × 60 Seconds)
```powershell
npm run test:load
```

### Quick Smoke Check (10 Virtual Users × 5 Seconds)
```powershell
npm run test:smoke
```

### Custom Profile
```powershell
node src/runLoadTest.js --vus=100 --duration=60 --think=100
```
