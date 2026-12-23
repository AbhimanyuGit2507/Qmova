#!/bin/bash
# Initial VPS Provisioning Script for YQ Platform (Hostinger Ubuntu 22.04+)
# Copy it to the new server and run it ONCE as root: bash vps-setup.sh

set -e

# 1. Update and install dependencies
echo "====> Updating system & installing dependencies..."
apt update && apt upgrade -y
apt install -y curl wget git ufw fail2ban jq make

# 2. Setup Swap space (crucial for 8GB RAM + heavy build steps)
if [ ! -f /swapfile ]; then
    echo "====> Creating 4GB Swap Space..."
    fallocate -l 4G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' | tee -a /etc/fstab
fi

# 3. Basic Firewall (UFW)
echo "====> Configuring UFW Firewall..."
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 4. Install Docker & Docker Compose Plugin
if ! command -v docker &> /dev/null; then
    echo "====> Installing Docker..."
    curl -fsSL https://get.docker.com -o get-docker.sh
    sh get-docker.sh
    rm get-docker.sh
fi

# 5. Prepare App Directory
APP_DIR="/var/www/yq"
echo "====> Preparing application directory at $APP_DIR..."
mkdir -p $APP_DIR
mkdir -p /var/backups/yq && chmod 700 /var/backups/yq
chown -R root:root $APP_DIR

echo "====> Setup Complete!"
echo "Next Steps:"
echo "1. Clone your git repository into $APP_DIR (e.g. git clone <repo> $APP_DIR)"
echo "2. In \"$APP_DIR/YQ Management\": copy .env.production.example to .env, fill it in, chmod 600 .env"
echo "3. Run scripts/deploy.sh there"
echo "4. Turn off SSH passwords: docs/GO_LIVE_RUNBOOK.md, section 2"
