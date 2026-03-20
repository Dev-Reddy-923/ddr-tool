import requests
import sys
import json
from datetime import datetime

class DDRAPITester:
    def __init__(self, base_url="https://ops-deviation.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0

    def run_test(self, name, method, endpoint, expected_status, data=None, files=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'} if not files else {}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers)
            elif method == 'POST':
                if files:
                    response = requests.post(url, files=files)
                else:
                    response = requests.post(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    if isinstance(response_data, dict) and 'message' in response_data:
                        print(f"   Response: {response_data['message']}")
                    elif isinstance(response_data, dict) and len(response_data) <= 3:
                        print(f"   Response keys: {list(response_data.keys())}")
                except:
                    pass
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_response = response.json()
                    print(f"   Error: {error_response}")
                except:
                    print(f"   Error text: {response.text[:200]}")

            return success, response.json() if success and response.content else {}

        except Exception as e:
            print(f"❌ Failed - Connection/Network Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test root API endpoint"""
        return self.run_test("Root API", "GET", "", 200)

    def test_parse_text_api(self):
        """Test parse text endpoint with sample DDR data"""
        sample_data = {
            "text": """Date	Station	Issue Category	Issue Description	KPI Impacted	Impact Units	Impact Value	Status
2024-08-15	DDP1	Equipment	Conveyor belt failure causing delays	SPLH	parcels/hour	-50	Open
2024-08-15	YVR1	Staffing	Short-staffed on morning shift	Sort Cost	hours	15	Open"""
        }
        
        success, response = self.run_test(
            "Parse Text Data", 
            "POST", 
            "ddr/parse-text", 
            200, 
            data=sample_data
        )
        
        if success:
            entries_count = len(response.get('entries', []))
            print(f"   Parsed {entries_count} entries")
            if entries_count > 0:
                print(f"   First entry station: {response['entries'][0].get('station', 'N/A')}")
        
        return success, response

    def test_analyze_ddr_api(self):
        """Test DDR analysis endpoint"""
        sample_entries = [
            {
                "date": "2024-08-15",
                "station": "DDP1", 
                "issue_category": "Equipment",
                "issue_description": "Conveyor belt failure causing delays",
                "kpi_impacted": "SPLH",
                "impact_units": "parcels/hour",
                "impact_value": "-50",
                "status": "Open",
                "root_cause": "",
                "evidence_link": "",
                "corrective_action": "",
                "eta": ""
            },
            {
                "date": "2024-08-15",
                "station": "YVR1",
                "issue_category": "Staffing", 
                "issue_description": "Short-staffed on morning shift",
                "kpi_impacted": "Sort Cost",
                "impact_units": "hours",
                "impact_value": "15",
                "status": "Open",
                "root_cause": "",
                "evidence_link": "",
                "corrective_action": "",
                "eta": ""
            }
        ]
        
        analysis_request = {
            "entries": sample_entries,
            "region": "SP",
            "week": "WK33"
        }
        
        success, response = self.run_test(
            "DDR Analysis", 
            "POST", 
            "ddr/analyze", 
            200, 
            data=analysis_request
        )
        
        if success:
            flags_count = len(response.get('flags', []))
            total_entries = response.get('total_entries', 0)
            print(f"   Analysis: {total_entries} entries, {flags_count} flags")
            if response.get('generated_email'):
                email_preview = response['generated_email'][:100] + "..." if len(response['generated_email']) > 100 else response['generated_email']
                print(f"   Email generated: {len(response['generated_email'])} chars")
        
        return success, response

    def test_history_endpoints(self):
        """Test history-related endpoints"""
        # Test get history
        success, response = self.run_test("Get History", "GET", "ddr/history", 200)
        
        if success:
            history_count = len(response) if isinstance(response, list) else 0
            print(f"   Found {history_count} historical reviews")
            
            # If there are reviews, test getting detail of first one
            if history_count > 0 and isinstance(response, list):
                first_review_id = response[0].get('id')
                if first_review_id:
                    success_detail, detail_response = self.run_test(
                        f"Get Review Detail", 
                        "GET", 
                        f"ddr/history/{first_review_id}", 
                        200
                    )
                    if success_detail:
                        print(f"   Detail loaded for review {first_review_id[:8]}...")
        
        return success

    def test_empty_parse_text(self):
        """Test parse text with empty data"""
        success, response = self.run_test(
            "Parse Empty Text", 
            "POST", 
            "ddr/parse-text", 
            200, 
            data={"text": ""}
        )
        return success

    def test_malformed_analysis(self):
        """Test analysis with missing required fields"""
        malformed_request = {
            "entries": [],  # Empty entries
            "region": "",   # Empty region
            "week": ""      # Empty week
        }
        
        # This should return 422 validation error or similar
        success, response = self.run_test(
            "Analysis with Empty Data", 
            "POST", 
            "ddr/analyze", 
            422  # Expected validation error
        )
        return success

def main():
    print("🧪 DDR Review System - Backend API Testing")
    print("=" * 50)
    
    tester = DDRAPITester()
    
    # Test sequence
    print("\n📋 Testing Core API Endpoints...")
    
    # Basic connectivity
    tester.test_root_endpoint()
    
    # Data parsing
    tester.test_parse_text_api()
    tester.test_empty_parse_text()
    
    # Analysis engine
    tester.test_analyze_ddr_api()
    
    # History functionality 
    tester.test_history_endpoints()
    
    # Error handling
    print(f"\n📋 Testing Error Handling...")
    tester.test_malformed_analysis()
    
    # Results
    print(f"\n📊 Test Results:")
    print(f"   Total Tests: {tester.tests_run}")
    print(f"   Passed: {tester.tests_passed}")
    print(f"   Failed: {tester.tests_run - tester.tests_passed}")
    print(f"   Success Rate: {(tester.tests_passed / tester.tests_run * 100):.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("\n✅ All backend tests passed!")
        return 0
    else:
        print(f"\n❌ {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())