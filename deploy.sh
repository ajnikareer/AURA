#!/bin/bash
# ============================================================
# AURA — Full deployment script
# Run this inside Google Antigravity terminal (or Cloud Shell)
# Pre-requisites: gcloud authenticated, Firebase CLI installed
# ============================================================

set -e   # exit on any error
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${CYAN}"
echo "  ╔══════════════════════════════════════╗"
echo "  ║   AURA — End-to-End Deployment       ║"
echo "  ╚══════════════════════════════════════╝"
echo -e "${NC}"

# ── 0. Collect config ──────────────────────────────────────
echo -e "${YELLOW}Step 0 — Configuration${NC}"
read -p "Enter your GCP Project ID: " GCP_PROJECT
read -p "Enter your Gemini API Key (from aistudio.google.com): " GEMINI_KEY
read -p "Enter your Firebase Project ID (same as GCP if linked): " FB_PROJECT
read -p "Enter your VITE_FIREBASE_API_KEY: " FB_API_KEY
read -p "Enter your VITE_FIREBASE_APP_ID: " FB_APP_ID
read -p "Enter your VITE_FIREBASE_MESSAGING_SENDER_ID: " FB_SENDER_ID
read -p "GCP Region [asia-south1]: " GCP_REGION
GCP_REGION=${GCP_REGION:-asia-south1}

echo ""
echo -e "${GREEN}✓ Config collected${NC}"
echo ""

# ── 0b. Patch .firebaserc with real project IDs ────────────
sed -i "s/YOUR_FIREBASE_PROJECT_ID/${FB_PROJECT}/g" .firebaserc
echo -e "${GREEN}✓ .firebaserc patched with project: ${FB_PROJECT}${NC}"
echo ""

# ── 1. Enable required GCP APIs ────────────────────────────
echo -e "${YELLOW}Step 1 — Enabling GCP APIs...${NC}"
gcloud config set project "$GCP_PROJECT"
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  --project="$GCP_PROJECT"
echo -e "${GREEN}✓ APIs enabled${NC}"
echo ""

# ── 2. Build & deploy backend to Cloud Run ─────────────────
echo -e "${YELLOW}Step 2 — Building backend Docker image...${NC}"
cd backend

gcloud builds submit \
  --tag "gcr.io/${GCP_PROJECT}/aura-backend" \
  --project="$GCP_PROJECT"

echo -e "${GREEN}✓ Docker image built${NC}"

echo -e "${YELLOW}  Deploying to Cloud Run...${NC}"
BACKEND_URL=$(gcloud run deploy aura-backend \
  --image "gcr.io/${GCP_PROJECT}/aura-backend" \
  --platform managed \
  --region "$GCP_REGION" \
  --allow-unauthenticated \
  --port 8080 \
  --set-env-vars "GOOGLE_API_KEY=${GEMINI_KEY},GOOGLE_CLOUD_PROJECT=${GCP_PROJECT}" \
  --project="$GCP_PROJECT" \
  --format="value(status.url)" 2>/dev/null)

# Fallback: get URL after deploy
if [ -z "$BACKEND_URL" ]; then
  BACKEND_URL=$(gcloud run services describe aura-backend \
    --platform managed --region "$GCP_REGION" \
    --format="value(status.url)" --project="$GCP_PROJECT")
fi

echo -e "${GREEN}✓ Backend deployed: ${BACKEND_URL}${NC}"
cd ..
echo ""

# ── 3. Write Vite env files ────────────────────────────────
echo -e "${YELLOW}Step 3 — Writing frontend env files...${NC}"

WS_URL=$(echo "$BACKEND_URL" | sed 's/https:/wss:/')

cat > apps/guest-pwa/.env.production <<EOF
VITE_BACKEND_WS_URL=${WS_URL}
VITE_BACKEND_API_URL=${BACKEND_URL}
VITE_FIREBASE_API_KEY=${FB_API_KEY}
VITE_FIREBASE_AUTH_DOMAIN=${FB_PROJECT}.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=${FB_PROJECT}
VITE_FIREBASE_STORAGE_BUCKET=${FB_PROJECT}.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=${FB_SENDER_ID}
VITE_FIREBASE_APP_ID=${FB_APP_ID}
EOF

cat > apps/admin-web/.env.production <<EOF
VITE_BACKEND_API_URL=${BACKEND_URL}
VITE_HOTEL_ID=demo-hotel
VITE_GUEST_PWA_URL=https://aura-guest.web.app
VITE_FIREBASE_API_KEY=${FB_API_KEY}
VITE_FIREBASE_AUTH_DOMAIN=${FB_PROJECT}.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=${FB_PROJECT}
VITE_FIREBASE_STORAGE_BUCKET=${FB_PROJECT}.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=${FB_SENDER_ID}
VITE_FIREBASE_APP_ID=${FB_APP_ID}
EOF

echo -e "${GREEN}✓ Env files written${NC}"
echo ""

# ── 4. Build all three frontend apps ──────────────────────
echo -e "${YELLOW}Step 4 — Building frontend apps...${NC}"

echo "  Building Guest PWA..."
cd apps/guest-pwa && npm install --silent && npm run build --silent
echo -e "  ${GREEN}✓ Guest PWA built${NC}"
cd ../..

echo "  Building Admin Web..."
cd apps/admin-web && npm install --silent && npm run build --silent
echo -e "  ${GREEN}✓ Admin Web built${NC}"
cd ../..

echo "  Building Staff App (web)..."
cd apps/staff-app && npm install --silent && npx expo export --platform web --output-dir dist --silent
echo -e "  ${GREEN}✓ Staff App (web) built${NC}"
cd ../..

echo "  Building KDS app..."
# Write KDS env file
cat > apps/kds/.env.production << KDSENV
VITE_FIREBASE_API_KEY=${FB_API_KEY}
VITE_FIREBASE_AUTH_DOMAIN=${FB_PROJECT}.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=${FB_PROJECT}
VITE_FIREBASE_STORAGE_BUCKET=${FB_PROJECT}.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=${FB_SENDER_ID}
VITE_FIREBASE_APP_ID=${FB_APP_ID}
VITE_HOTEL_ID=demo-hotel
VITE_BACKEND_URL=${BACKEND_URL}
VITE_BACKEND_WS_URL=${WS_URL}
VITE_GEMINI_API_KEY=${GEMINI_KEY}
KDSENV
cd apps/kds && npm install --silent && npm run build --silent
echo -e "  ${GREEN}✓ KDS app built${NC}"
cd ../..

echo ""

# ── 5. Deploy Firestore rules + indexes ───────────────────
echo -e "${YELLOW}Step 5 — Deploying Firestore rules and indexes...${NC}"
firebase use "$FB_PROJECT"
firebase deploy --only firestore --project="$FB_PROJECT"
echo -e "${GREEN}✓ Firestore rules deployed${NC}"
echo ""

# ── 6. Deploy all three apps to Firebase Hosting ──────────
echo -e "${YELLOW}Step 6 — Deploying to Firebase Hosting...${NC}"
firebase target:apply hosting guest aura-guest    --project="$FB_PROJECT"
firebase target:apply hosting admin aura-admin    --project="$FB_PROJECT"
firebase target:apply hosting staff aura-staff-web --project="$FB_PROJECT"
firebase target:apply hosting kds   aura-kds       --project="$FB_PROJECT"
firebase deploy --only hosting --project="$FB_PROJECT"
echo -e "${GREEN}✓ All four apps deployed (guest / admin / staff / kds)${NC}"
echo ""

# ── 7. Seed demo data ─────────────────────────────────────
echo -e "${YELLOW}Step 7 — Seeding demo hotel data...${NC}"
cd firebase
GOOGLE_CLOUD_PROJECT="$GCP_PROJECT" \
FIREBASE_PROJECT_ID="$FB_PROJECT" \
VITE_FIREBASE_API_KEY="$FB_API_KEY" \
VITE_FIREBASE_APP_ID="$FB_APP_ID" \
node seed_demo_hotel.js
cd ..
echo -e "${GREEN}✓ Demo hotel seeded${NC}"
echo ""

# ── Done ──────────────────────────────────────────────────
echo -e "${CYAN}"
echo "  ╔══════════════════════════════════════════════════════════╗"
echo "  ║   🚀 AURA is live!                                       ║"
echo "  ╠══════════════════════════════════════════════════════════╣"
echo "  ║                                                          ║"
echo -e "  ║  Backend:    ${BACKEND_URL}"
echo "  ║  Guest PWA:  https://aura-guest.web.app?hotel=demo-hotel&room=304"
echo "  ║  Admin Web:  https://aura-admin.web.app"
echo "  ║  Staff App:  https://aura-staff-web.web.app"
echo "  ║  KDS:        https://aura-kds.web.app?hotel_id=demo-hotel"
echo "  ║                                                          ║"
echo "  ║  Demo flow:                                              ║"
echo "  ║  1. Open Guest PWA — hold PTT — say 'Dal Makhani'        ║"
echo "  ║  2. Watch ticket appear live in Staff App                ║"
echo "  ║  3. Ask AURA Command 'any SLA breaches?' in Admin Web    ║"
echo "  ╚══════════════════════════════════════════════════════════╝"
echo -e "${NC}"
