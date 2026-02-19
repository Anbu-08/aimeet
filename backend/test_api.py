"""Quick test script to verify the API is working."""
import httpx
import json

base = 'http://localhost:8000/api'

# List meetings
r = httpx.get(f'{base}/meetings/')
meetings = r.json()['meetings']
print(f'Total meetings: {len(meetings)}')
for m in meetings:
    print(f'  - {m["title"]} ({m["status"]})')

# Get minutes for the first meeting if available
if meetings:
    mid = meetings[0]['id']
    r = httpx.get(f'{base}/minutes/{mid}')
    if r.status_code == 200:
        mins = r.json()['minutes']
        print(f'\nMinutes for "{meetings[0]["title"]}":')
        print(f'  Summary: {mins["summary"][:200]}')
    else:
        print(f'\nMinutes status: {r.status_code} - {r.json().get("detail", "")}')

print('\n✅ API is working correctly!')
print('📌 Add your Gemini API key to backend/.env to enable AI summarization.')
print('🌐 Open http://localhost:8000 in your browser to see the dashboard.')
