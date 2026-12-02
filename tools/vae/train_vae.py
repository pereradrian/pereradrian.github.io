"""Train the 2-D latent VAE used by /vae and export browser assets.

Usage:  python tools/vae/train_vae.py <mnist_dir> <out_dir>

<mnist_dir> must contain train-images-idx3-ubyte.gz and train-labels-idx1-ubyte.gz.
Writes to <out_dir>:
  decoder.json      8-bit quantized decoder weights (TF.js dense kernel layout [in, out])
  latents.json      2-D means of 3000 training digits + labels (for the scatter overlay)
  mnist_<k>.png     10 000-digit sprite sheets (100 x 100 tiles of 28 x 28), streamed for live training
  labels.txt        labels of the sprite digits, one char per digit
The architecture must match vae/vae.js.
"""
import base64, gzip, json, sys, time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

torch.manual_seed(0)
np.random.seed(0)

HID1, HID2, LAT = 512, 256, 2


def load_mnist(d):
    d = Path(d)
    with gzip.open(d / "train-images-idx3-ubyte.gz") as f:
        x = np.frombuffer(f.read(), np.uint8, offset=16).reshape(-1, 784)
    with gzip.open(d / "train-labels-idx1-ubyte.gz") as f:
        y = np.frombuffer(f.read(), np.uint8, offset=8)
    return x, y


class VAE(nn.Module):
    def __init__(self):
        super().__init__()
        self.e1 = nn.Linear(784, HID1)
        self.e2 = nn.Linear(HID1, HID2)
        self.mu = nn.Linear(HID2, LAT)
        self.lv = nn.Linear(HID2, LAT)
        self.d1 = nn.Linear(LAT, HID2)
        self.d2 = nn.Linear(HID2, HID1)
        self.d3 = nn.Linear(HID1, 784)

    def encode(self, x):
        h = F.relu(self.e2(F.relu(self.e1(x))))
        return self.mu(h), self.lv(h)

    def decode(self, z):
        return torch.sigmoid(self.d3(F.relu(self.d2(F.relu(self.d1(z))))))

    def forward(self, x):
        mu, lv = self.encode(x)
        z = mu + torch.randn_like(mu) * torch.exp(0.5 * lv)
        return self.decode(z), mu, lv


def quant(w):
    w = w.astype(np.float32)
    lo, hi = float(w.min()), float(w.max())
    q = np.round((w - lo) / (hi - lo) * 255).astype(np.uint8)
    return {"shape": list(w.shape), "min": lo, "max": hi, "data": base64.b64encode(q.tobytes()).decode()}


def main(mnist_dir, out_dir):
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    x, y = load_mnist(mnist_dir)
    X = torch.tensor(x, dtype=torch.float32) / 255.0
    model = VAE()
    opt = torch.optim.Adam(model.parameters(), lr=1e-3)
    epochs, bs = 40, 128
    for ep in range(epochs):
        t0, tot = time.time(), 0.0
        perm = torch.randperm(len(X))
        for i in range(0, len(X), bs):
            xb = X[perm[i:i + bs]]
            rec, mu, lv = model(xb)
            bce = F.binary_cross_entropy(rec, xb, reduction="sum")
            kl = -0.5 * torch.sum(1 + lv - mu.pow(2) - lv.exp())
            loss = (bce + kl) / len(xb)
            opt.zero_grad()
            loss.backward()
            opt.step()
            tot += loss.item() * len(xb)
        if ep == 29:
            for g in opt.param_groups:
                g["lr"] = 3e-4
        print(f"epoch {ep + 1:02d}  loss {tot / len(X):.2f}  {time.time() - t0:.1f}s", flush=True)

    model.eval()
    dec = {}
    for name in ("d1", "d2", "d3"):
        layer = getattr(model, name)
        dec[name] = {"kernel": quant(layer.weight.detach().numpy().T), "bias": quant(layer.bias.detach().numpy())}
    (out / "decoder.json").write_text(json.dumps({"arch": [LAT, HID2, HID1, 784], "layers": dec}))

    idx = np.random.choice(len(X), 3000, replace=False)
    with torch.no_grad():
        mu, _ = model.encode(X[idx])
    (out / "latents.json").write_text(json.dumps({
        "z": [round(float(v), 3) for v in mu.numpy().ravel()],
        "y": "".join(str(int(v)) for v in y[idx]),
    }))

    # Streaming sprite sheets for in-browser training (first 30 000 digits).
    for k in range(3):
        block = x[k * 10000:(k + 1) * 10000].reshape(100, 100, 28, 28).transpose(0, 2, 1, 3).reshape(2800, 2800)
        Image.fromarray(block).save(out / f"mnist_{k}.png", optimize=True)
    (out / "labels.txt").write_text("".join(str(int(v)) for v in y[:30000]))
    print("done")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
