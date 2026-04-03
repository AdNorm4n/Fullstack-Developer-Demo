#!/bin/bash

# Smoke Test Script
# Tests basic functionality of deployed API

API_ENDPOINT=$1

if [ -z "$API_ENDPOINT" ]; then
  echo "Usage: ./smoke-test.sh <API_ENDPOINT>"
  exit 1
fi

echo "🔍 Running smoke tests against: $API_ENDPOINT"

# Test 1: Health Check
echo "Test 1: Health endpoint..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API_ENDPOINT/api/health")
if [ "$HTTP_CODE" == "200" ]; then
  echo "✅ Health check passed"
else
  echo "❌ Health check failed (HTTP $HTTP_CODE)"
  exit 1
fi

# Test 2: API Availability
echo "Test 2: API availability..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API_ENDPOINT/api/chat" \
  -X POST \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer dummy-token")

if [ "$HTTP_CODE" == "401" ] || [ "$HTTP_CODE" == "200" ]; then
  echo "✅ API is responding"
else
  echo "❌ API not responding correctly (HTTP $HTTP_CODE)"
  exit 1
fi

# Test 3: CORS Headers
echo "Test 3: CORS configuration..."
CORS_HEADER=$(curl -s -I "$API_ENDPOINT/api/chat" | grep -i "access-control-allow-origin")
if [ ! -z "$CORS_HEADER" ]; then
  echo "✅ CORS headers present"
else
  echo "⚠️ Warning: CORS headers not found"
fi

echo ""
echo "✅ All smoke tests passed successfully!"
exit 0
