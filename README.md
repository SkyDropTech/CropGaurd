# CropGuard

CropGuard takes a photo of a crop leaf and tells a farmer what disease it is, what to do about it in Marathi, and where in the district it was found. It is built for small farmers in Maharashtra who have a phone, a sick crop, and no quick way to get an answer. The identity we are building toward, in our own project document's words: **CropGuard, intelligent crop disease detection and assistance, anywhere and anytime.**

Status as of 18 December 2026: working prototype. It runs offline on a Windows laptop and has not yet been used by a farmer.

This README is deliberately split in two. The first half is what runs today, and every claim in it can be checked by running the app or opening a file in this repository. The second half is the platform we intend to build, marked as the target design, with the dependency that has to be true before each piece is worth starting.

---

## The problem

Indian farmers lose about a third of what they could grow to insects and disease, before harvest.

| What | Number | Source |
|---|---|---|
| Average yield loss to insect pests and plant diseases in India | 31.87% combined (16.85% insects, 15.02% diseases) | ICAR-NRIIPM, *Crop Yield Losses in India* (2026), Thangavelu et al. |
| Same loss in vegetables | 40.56% combined, 22.88% from disease alone | same report |
| Annual economic loss | about Rs 6.15 lakh crore | same report |
| Holdings under 2 hectares | 88.4% of all holdings; average holding 0.96 ha | 11th Agricultural Census (2021-22), released 9 Dec 2026 |
| Public extension reach | one extension officer per 1,162 operational holdings, against a recommended 1:750 | ICRISAT/MANAGE review of Indian extension, citing Gulati et al. 2018 |
| Where farmers actually ask | nearly 40% turn to progressive farmers and input dealers rather than government agencies or universities | Situation Assessment Survey data, reported by The Hindu BusinessLine, Nov 2022 |

Those numbers point at one specific gap. A farmer who sees spots on a tomato leaf has three routes to a name for it: wait and watch, travel to a Krishi Vigyan Kendra or the block agriculture office, or ask the dealer who sells the remedy. The first costs a week, and a fungal disease can take a field in a week. The second costs a day of travel and wages for a 0.96 hectare holding. The third is free and immediate, which is why it wins, and it ends in a sale.

A phone camera plus a model that runs without a network is a fourth route, and it is the one we are building.

---

## What works today

A trained image classifier, a local web app that runs on a laptop with the internet switched off, and a district map for an agriculture officer. All three are in this repository.

**The model.** MobileNetV3-Small, fine-tuned on 21 PlantVillage classes across four crops: tomato (10 classes), potato (3), grape (4) and maize (4). Input 128x128, PyTorch, CPU only, no GPU anywhere in the pipeline. Trained on about 9,600 images; **98.52% accuracy on 1,624 images held out of training**. The weakest class is tomato late blight at 93.8% (75 of 80 correct), which is also the class where a miss matters most. The full per-class table is in `train/last_run_report.json`.

**The app.** A FastAPI server plus a single-page vanilla JS frontend. The farmer takes a photo, picks a file, or taps "use an example photo" to run one of the 21 bundled sample leaves. The result screen shows the disease, a calibrated confidence, four numbered treatment steps in Marathi, the KVK helpline line, and a confirmation that the report went onto the map. Below 60% confidence it says it is not sure instead of guessing. Marathi is the default language with an English toggle. Everything runs on `127.0.0.1:8000`; after the first install it needs no internet, and a phone on the same WiFi can use it.

**The officer map.** All 34 Maharashtra districts, drawn from a boundary file bundled with the app, so it renders with the internet off. No map tiles, no Leaflet, no API key. Two modes: *All diseases*, where each district takes the colour of its dominant disease and the fill depth carries how many farms reported it; and *single disease*, chosen from chips, where the state switches to a green-to-red ramp with its own gradient legend. Tapping a district opens a panel with the per-disease breakdown, farm counts and a 7-day trend strip. A district with 3 or more distinct farms reporting the same disease in 7 days gets an outbreak pill. Districts with no reports are flat cream with visible borders, so a quiet district cannot be mistaken for a mild outbreak.

**The report log.** Every diagnosis is written to `app/data/reports.json` with a crop, a label, a confidence, a location and a perceptual hash. The hash means the same photo submitted twice does not inflate a district's count.

| Path | What it is |
|---|---|
| `app/server.py` | FastAPI server: `/api/predict`, `/api/report`, `/api/summary`, static file serving |
| `app/model/cropguard_mobilenetv3s.pt` | Trained weights, class list and the fitted temperature (6.3 MB) |
| `app/content/treatments.json` | Marathi and English treatment text for all 21 classes, with sources |
| `app/static/` | `index.html`, `app.js`, `style.css`, `districts.json`, `maharashtra.json`, `names.json` |
| `samples/` | One example leaf per class, 21 images |
| `train/train_model.py` | Reproduces the model from a data folder |
| `train/export_onnx.py` | Exports the model to ONNX. Written and tested once; not wired into the app |
| `train/last_run_report.json`, `train/stress_test.json` | Per-class accuracy, and the degraded-photo results below |
| `start.bat`, `start.sh`, `requirements.txt` | Launchers |

**What is not built yet:** accounts and login, any cloud service, inference inside the browser on the phone, the offline sync queue, the assistant, the expert dashboard, unknown-disease detection, model versioning and distribution, and any real field data. Section 5 onward is where those live.

---

## How to run it

For a student on Windows, from a fresh machine.

1. Install Python 3.10 or newer from [python.org](https://www.python.org/downloads/). On the first installer screen, tick **"Add python.exe to PATH"**. This is the step people miss, and without it nothing else works.
2. Unzip `CropGuard_demo.zip` somewhere you can write to, for example `C:\CropGuard`. Keep the folder structure as it is.
3. Double-click `start.bat`.
4. The first run needs internet once. It creates a virtual environment and installs five packages: FastAPI, Uvicorn, PyTorch, torchvision and Pillow. This takes a few minutes and prints progress. Later runs skip it.
5. The black window prints the address and opens your browser at `http://127.0.0.1:8000`. If port 8000 is already taken it uses 8001, 8002 and so on, and prints the port it chose.
6. Scan a leaf from `samples/` with the camera, or tap "use an example photo".
7. Now unplug the internet and scan another one. It still works. That is the whole point of the build, so test it that way at least once.
8. Officer view: `http://127.0.0.1:8000/#map`. Straight into the diagnosis flow: `http://127.0.0.1:8000/#demo`. On a phone connected to the same WiFi, use the second address printed in the window, something like `http://192.168.1.7:8000`.

| Symptom | What to do |
|---|---|
| `'python' is not recognized` | Python is installed without PATH. Reinstall and tick "Add python.exe to PATH", or run `py -3 start.bat`. |
| pip fails during the first run | No internet, or a blocked network. The window prints the pip error; reconnect and run `start.bat` again. |
| Browser opens on a blank page | Wait a few seconds and reload. If the window shows a port other than 8000, use that one. |
| `Model file is missing from app\model\` | The unzip was incomplete, or the file was moved. Re-unzip, or retrain with `python train\train_model.py --data <your data folder>`. |
| Phone cannot reach the address | Windows Firewall is blocking Python. Allow it on private networks, and check both devices are on the same WiFi. |

---

## Target architecture (not built yet)

Everything in this section is the plan. It is written down so the team builds in an order that does not waste weeks, not because any of it exists.

| Layer | Today | Target | The dependency that has to be true first |
|---|---|---|---|
| Inference | PyTorch on the laptop CPU | ONNX Runtime Web in a Web Worker on the phone | A quantised model that actually loads and infers in a mobile browser, measured on a real mid-range Android |
| Storage | One JSON file on the laptop | IndexedDB on the device, with a sync queue | A backend API with idempotent upload IDs |
| Cloud | None | FastAPI, MongoDB Atlas, object storage for images | Hosting, plus a decision about where farmer photos and locations are allowed to live |
| Assistant | None | CropGuard Assistant, one conversational agent, Marathi/Hindi/English | A real low-confidence case to hand it, plus guardrails and a native-speaker review |
| Unknown disease | None | Open-set detection, case IDs, expert escalation | A field dataset. Confidence scores alone cannot establish that a disease is new |
| Experts | None | Verification dashboard, trusted labels | Named agronomists or a KVK partnership, plus auth and roles |
| Improvement | Manual retraining | Curated dataset, evaluation gate, model versions pushed to devices | Verified labels and a regression test that blocks a worse model |
| Community intelligence | None | District clusters, unusual-report alerts | Real report volume, and statistics that survive scrutiny |

**Hybrid inference.** Two models, one on the device and one in the cloud, with a comparison layer between them. The rules we will keep from the spec: do not average confidence across models; when the two disagree, escalate rather than pick a winner; when the photo is bad, ask for another photo instead of answering. Two models double the work and the validation, so we do not start this until the on-device path works on its own.

**Offline first.** The farmer's phone must be able to capture, infer, store and queue without a network. That means IndexedDB object stores for uploads, predictions and the sync queue, image blobs stored as blobs rather than URLs, and a retry path that does not rely on Background Sync, because browser support for it is uneven. Today the queue does not exist because there is nothing to sync to.

**CropGuard Assistant.** One assistant, not several. It activates when both models are unsure, asks the questions a good extension officer would ask (which part of the plant, when it started, how many plants, another photo), and either lands on a known disease or opens an expert case. Hard rules: it does not invent disease names, does not present a guess as a diagnosis, does not give pesticide doses, and does not change model labels from a conversation. This is the piece most likely to do harm if it is rushed, which is why it comes after the field numbers.

**Unknown disease and expert verification.** Cases where both models are unsure become a case with an ID, the image, the farmer's answers and both predictions. An expert marks it as a known disease, a possible new one, or inconclusive. Only verified cases enter the knowledge base. The spec is right that this is not a confidence-threshold problem; it needs an open-set method and real field images.

**Continuous improvement.** Collect, deduplicate, label by an expert, retrain, evaluate against the existing classes, then publish a version. Never train on unverified submissions, and never ship a model without checking that it did not get worse on the classes that already worked.

**Community intelligence.** District-level clusters, changes in reporting frequency, unusual reports. Three reports in a district is an anecdote, so the alerting design has to wait for real volume. Our own 3-farm outbreak rule is a demo threshold, not an epidemiological one.

---

## Build order

| Milestone | When | Deliverable | Exit test |
|---|---|---|---|
| **M0. Demo** | done, Dec 2026 | Model, local app, officer map, honest numbers | Runs offline on a Windows laptop, one leaf in, Marathi steps out |
| **M1. Finale hardening** | now to 26 Dec | Nothing new. Real leaf photos, UI fixes found by using it, a rehearsed offline run, a printed fallback plan | Three leaves photographed outside the samples folder, and the app's answers written down, right or wrong |
| **M2. On-device inference** | weeks 1 to 3 after finale | Quantised ONNX model, ort-web in a Web Worker, model cached on first load, a PWA shell | Airplane mode on a real Android phone: capture, infer in under about 1.5 seconds, result saved |
| **M3. Backend and sync** | weeks 4 to 6 | FastAPI on a host, MongoDB Atlas, object storage, sync queue with idempotent IDs | 20 reports created offline on a phone, all present on the server after reconnect, no duplicates |
| **M4. Crops that matter here** | weeks 7 to 9 | Cotton, sugarcane, onion, pomegranate, soybean, rice classes; 500+ real field photos; published field accuracy | A field accuracy number, published whatever it is |
| **M5. Assistant and expert review** | weeks 10 to 12 | Assistant with guardrails, case pipeline, expert dashboard | An unsure case reaches a named expert and comes back verified |

M2 is the most valuable milestone on that list, because offline inference on the phone is the project's whole claim. M4 is the one that decides whether this is a real product or a good demo, because the model currently covers four crops and Maharashtra grows several others.

**Deliberately deferred:** community intelligence and outbreak alerting at scale, over-the-air model distribution, farmer accounts and history, languages beyond Marathi, Hindi and English, and any multi-model comparison. Each one is a month of work and none of them makes the offline claim more true.

If time runs short, cut in this order: English polish, the officer map's trend strip, then the example-photo button. Do not cut the field photos in M1.

---

## Honest limits

**The data is lab imagery.** PlantVillage is 54,306 images of single leaves, picked off the plant and photographed against a plain background under even light (Mohanty et al., 2016). A field photo has soil, hands, shadows, three leaves in the frame and a phone that moved. Our 98.52% is a number about PlantVillage, not about a farmer's field.

**The split flatters us.** PlantVillage contains several photos from the same leaf and the same photography session. A random split can put near-duplicates on both sides, so 98.5% is an upper bound, not an estimate of field performance.

**We measured how far it drops.** 600 held-out images, degraded to imitate a phone photo in a field:

| Condition | Accuracy | Mean confidence | Below the 60% not-sure line |
|---|---|---|---|
| clean | 98.8% | 98.8% | 0.3% |
| blur | 55.0% | 74.9% | 28.8% |
| dark | 97.5% | 97.3% | 1.5% |
| low contrast | 98.3% | 97.9% | 1.3% |
| heavy JPEG | 93.2% | 93.3% | 6.2% |
| rotated 22 degrees | 98.0% | 97.5% | 1.2% |
| blur + dark + JPEG | 72.2% | 75.8% | 28.0% |

Blur is what breaks it. The useful part is that confidence falls with accuracy, so the not-sure screen fires on bad photos instead of confidently guessing. Full table in `train/stress_test.json`.

**The map is simulated.** The 13 reports behind the screenshots are seeded demo data, and when a laptop has no GPS the app places reports near a demo location with small random offsets. No farmer has used this yet. The district boundaries are real; the reports are not.

**Four crops, and not the right four for Maharashtra.** The model covers tomato, potato, grape and maize, because that is what PlantVillage has. It has no cotton, sugarcane, onion, pomegranate, soybean or rice, which is most of what the state actually grows. Adding them needs a field dataset, not a bigger model.

**Confidence is calibrated, and the calibration is lab-shaped.** Softmax outputs are scaled by a temperature of 1.40, fitted on the held-out set (log-loss 0.0532 to 0.0479). On clean images that moves mean confidence from 99.2% to 98.6% and no further, because the model really is that certain and really is right that often. A temperature fitted on lab images does not transfer to field images.

**One model, so no cross-check.** The spec's rule about not comparing confidence across models is easy to keep right now: there is only one model.

**The laptop is the server.** It serves over the local network with no authentication. Anyone on that WiFi can post reports. That is acceptable for a demo in a room and not acceptable anywhere else.

**No agronomist has reviewed the treatment text.** It is compiled from published extension material and each entry cites its source in `app/content/treatments.json`, but no plant pathologist has signed it off. A wrong treatment recommendation is the most damaging thing this app could produce, and this is a safety item, not a nice-to-have. Before any farmer relies on it, a KVK officer or agronomist reviews all 21 entries.

---

## Team and credits

**Team SkyFusion**, AIT Pune. Entered in the VYOM National Level Hackathon cum Project Competition, Software Domain 3 (AI, ML and Computational Intelligence), finale 26 December 2026 at GECA, Chhatrapati Sambhaji Nagar.

| Name | Role |
|---|---|
| `<name>` | Project lead, demo and pitch |
| `<name>` | Machine learning, training and evaluation |
| `<name>` | App and map frontend |
| `<name>` | Documentation, field testing, Marathi review |

**Built on:** the PlantVillage dataset (Mohanty, Hughes and Salathé, *Using Deep Learning for Image-Based Plant Disease Detection*, Frontiers in Plant Science, 2016); MobileNetV3 (Howard et al., 2019); PyTorch and torchvision; FastAPI and Uvicorn; district boundaries derived from an open India district GeoJSON (GADM-derived boundaries, `NAME_1`/`NAME_2` fields), simplified for the web. The 21 images in `samples/` are PlantVillage images included for demonstration. Check the dataset's licence before publishing them or redistributing the app.

**Sources**

1. Thangavelu R. et al. (2026). *Crop Yield Losses in India: Economic Impact of Insect Pests and Diseases.* ICAR-NRIIPM, New Delhi. [Report PDF](https://nriipm.res.in/ncipmpdfs/Publication/CropYieldLossesInIndia.pdf); summary at [Indian Entomologist](https://www.indianentomologist.org/post/from-crop-losses-to-economic-losses-icar-analysis-highlights-the-impact-of-insect-pests-and-disease).
2. Ministry of Agriculture and Farmers Welfare, *11th Agricultural Census (2021-22)*, released 9 December 2026, as reported by [Moneycontrol](https://www.moneycontrol.com/news/business/economy/india-s-average-farm-size-falls-below-one-hectare-for-first-time-govt-data-14100168.html).
3. Gulati et al. (2018), in *Agriculture Extension System in India: A Meta-analysis*, ICRISAT, [PDF](https://oar.icrisat.org/11401/1/Agriculture-Extension-System-in-India-A-Meta-analysis.pdf).
4. Situation Assessment Survey data on technical advice, reported by [The Hindu BusinessLine, November 2022](https://www.thehindubusinessline.com/data-stories/data-focus/who-do-farmers-turn-to-for-technical-advice/article66119630.ece).
5. Mohanty S.P., Hughes D.P., Salathé M. (2016). *Using Deep Learning for Image-Based Plant Disease Detection.* Frontiers in Plant Science 7:1419. [Paper](https://www.frontiersin.org/journals/plant-science/articles/10.3389/fpls.2016.01419/full); [dataset](https://huggingface.co/datasets/mohanty/PlantVillage).
6. Noyan M.A. (2022). *Uncovering bias in the PlantVillage dataset.* [arXiv:2206.04374](https://arxiv.org/pdf/2206.04374).
