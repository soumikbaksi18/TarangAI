# Raspberry Pi kiosk

The counter screen runs on a Raspberry Pi (tested on a Pi 5, Raspberry Pi OS / Debian 13, labwc on Wayland, 7" 1024×600 touch screen). The FastAPI backend runs on another machine on the same network.

## Install

```bash
# on the Pi: Node without sudo (any Node ≥ 20 works)
~/miniforge3/bin/conda create -y -n node -c conda-forge nodejs=22

# from your laptop: copy the frontend and build it with the backend's address
rsync -a --delete --exclude node_modules --exclude .next frontend/ pi@raspberrypi.local:~/tarangai-frontend/
ssh pi@raspberrypi.local 'export PATH=$HOME/miniforge3/envs/node/bin:$PATH; cd ~/tarangai-frontend &&
  echo NEXT_PUBLIC_API_URL=http://<laptop-ip>:8000 > .env.production.local && npm ci && npm run build'

# copy the launcher and start it with the desktop
scp kiosk/start-tarangai.sh pi@raspberrypi.local:~/
ssh pi@raspberrypi.local 'chmod +x ~/start-tarangai.sh && echo "~/start-tarangai.sh &" >> ~/.config/labwc/autostart'
```

Add the Pi's origin to the backend's `CORS_ORIGINS` if you change the port. The default `http://localhost:3000` already matches.

## Wi-Fi settings

Menu → **Device → Wi-Fi** lists nearby networks (with their band, so you can pick 5 GHz) and joins one. Secured networks you haven't joined before ask for the password on an on-screen keyboard.

How it works:

- The kiosk's own Next server exposes `GET /api/wifi` (scan) and `POST /api/wifi/connect`, which run `nmcli` on the Pi.
- They only answer when the server was started with `KIOSK_WIFI=1` (the launcher sets it) **and** the request comes from `localhost`. Anywhere else they return 404 and the menu item is hidden.
- `nmcli` runs as the desktop user. NetworkManager's default polkit rules let the logged-in user scan and connect; check with `nmcli general permissions`.

The frontend has the backend's IP baked in at build time (`NEXT_PUBLIC_API_URL`). After moving the Pi to another network, make sure that address is reachable from there, or rebuild with the new one.

On a Pi, Wi-Fi on 2.4 GHz shares the radio with Bluetooth, so a Bluetooth speaker can stutter. Prefer a 5 GHz network.
