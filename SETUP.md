# Set up your own Fitlog

Fitlog is a food, macro and step tracker that runs as a web app on your iPhone Home Screen. This guide gets you your own copy, with your own data. It costs nothing, and you don't need a Mac or a paid Apple developer account.

**You need:** an iPhone, a GitHub account, a Google account, and a computer for steps 1, 4 and 5.

| Step | What you get |
|---|---|
| 1. Copy the app | Your own link to Fitlog |
| 2. Add it to your iPhone | An app icon on your Home Screen |
| 3. Scan your first food | Foods without typing out the label |
| 4. Make your food sheet (optional) | Foods, meals and diary entries you can add from a spreadsheet |
| 5. Connect steps and backup (optional) | Steps from Apple Health, and a copy of your data in your Google Drive. Needs the sheet from step 4 |

Fitlog is ready to use after step 3.

## 1. Copy the app

1. Open https://github.com/subrojitsaha/Fitlog and click **Fork**, then **Create fork**.
2. In your fork, open **Settings > Pages**.
3. Under **Build and deployment**, set Source to **Deploy from a branch**. Pick the only branch in the list and the folder `/docs`, then **Save**.
4. Wait about a minute and refresh the page. Your link appears at the top: `https://YOUR-USERNAME.github.io/Fitlog/`. Type the capital F, because the link is case-sensitive.

Decide on the repo name before step 2. The link comes from that name, and your iPhone treats a new link as a new, empty app.

## 2. Add it to your iPhone

1. Open your link in **Safari**.
2. Tap **Share > Add to Home Screen > Add**.
3. From now on, open Fitlog from that icon. The icon and Safari keep separate data.

What you type into the app is stored on your phone only, unless you connect the backup in step 5. Use **Settings > Backup > Save a file** now and then, and always before you delete the icon or change the link.

## 3. Scan your first food

1. On Home, tap the camera in the bottom bar and take or choose up to three photos. Use one of the nutrition table, and one of the front of the pack for the name.
2. Write how much you had, for example `40g` or `half a pack`.
3. Tap **Fill in the details** and check the numbers against the pack. The name and brand are a guess, so check those too.
4. Tap **Add to diary** and pick the meal. Turn on **Also save to My foods** if you eat it often.
5. Tap **Add to lunch**, or whichever meal you picked.

The photos are read on your phone and aren't sent anywhere, unless you connect Gemini (below). The first scan downloads the reader, about 10 MB, so do it with internet. After that it works offline.

**Better names, optional.** Connect Google's Gemini in Settings > Scan with Gemini, with your own free key from [Google AI Studio](https://aistudio.google.com/apikey). Scans are then read by Gemini when you're online, and by the phone when you're not or when the free daily limit is used up. With Gemini on, the photos you scan go to Google, which may use them to improve its products on the free plan. The key stays on your phone.

If a photo can't be read, take it closer, flat and without glare. For food without a label, tap the plus in the bottom bar and type the values in.

## 4. Make your food sheet (optional)

A Google Sheet is handy when you want to add many foods at once, or have an AI chat add them for you. It's also how steps reach the app.

1. Download [fitlog-sheet-template.xlsx](https://github.com/subrojitsaha/Fitlog/raw/HEAD/fitlog-sheet-template.xlsx).
2. Upload it to [Google Drive](https://drive.google.com), open it, and choose **File > Save as Google Sheets**. Use that new copy from here on.
3. Click **Share** and set General access to **Anyone with the link**, role **Viewer**. The app reads the sheet without signing in, so it needs this.
4. In Fitlog, open **Settings > Food sheet**, paste the sheet link and tap **Save and connect**. The example food, Banana, should show up under Saved > My foods. You can delete its row afterwards.

Anyone who has the sheet link can read what's in the sheet, so keep the link private and don't put it in your repo.

The sheet has four tabs. Keep their names and the first row as they are.

| Tab | One row is | Columns |
|---|---|---|
| **Foods** | A food, with values per 100 g | Name, Brand, Serving label, Serving g, calories, macros, vitamins and minerals, Notes, Category, My foods |
| **Log** | Something you ate | ID, Date, Meal, Food, Brand, Amount, Unit, Notes |
| **Meals** | One food in a saved meal | Meal, Food, Brand, Amount, Unit, Servings, Notes |
| **Steps** | A day | Date, Steps, Active |

- **My foods:** `Yes` shows the food in your list. `No` keeps it for diary entries only.
- **Log:** Date is `YYYY-MM-DD`. Meal is Breakfast, Lunch, Dinner or Snacks. Unit is `g` or the food's serving label. Give every row its own ID.
- **Names must match.** A food in Log or Meals has to be in Foods with the same name and brand.
- Leave a cell empty when the label doesn't list that value.

The app checks the sheet every 15 seconds while it's open.

**Adding rows with an AI chat:** send a photo of the nutrition label to Claude, or any AI chat that can read images, with this message:

```text
Read this nutrition label and give me one tab-separated row that I can paste into a spreadsheet.
Convert every value to per 100 g. Leave a value empty if the label doesn't show it. Don't guess.
The whole pack weighs ___ g.

Columns, in this order:
Name, Brand, Serving label, Serving g, Calories kcal, Protein g, Carbs g, Fat g, Fibre g, Sugar g,
Saturated fat g, Trans fat g, Cholesterol mg, Sodium mg, Potassium mg, Calcium mg, Iron mg,
Magnesium mg, Zinc mg, Phosphorus mg, Vitamin A ug, Vitamin C mg, Vitamin D ug, Vitamin E mg,
Vitamin B6 mg, Vitamin B12 ug, Folate ug, Notes, Category, My foods

Use "1 pack" as the serving label, the pack weight as Serving g, and Yes for My foods.
```

Paste the row into the next empty line of the **Foods** tab and check the numbers against the label. If your AI chat is connected to Google Sheets, it can add the row for you.

## 5. Connect steps and backup (optional)

A web app can't read Apple Health. A small script in your sheet receives the steps, and an iPhone Shortcut sends them. The same script saves the app's backup.

**The script, on a computer:**

1. In your food sheet, open **Extensions > Apps Script** and delete what's there.
2. Copy the script from Fitlog, under **Settings > Steps from Apple Health > Copy script**. Paste it in and save.
3. If you don't live in India, change `Asia/Kolkata` in the script to your own time zone, for example `Europe/London`.
4. Click **Deploy > New deployment**, then the gear icon, then **Web app**. Set Execute as to **Me** and Who has access to **Anyone**. Deploy, allow access, and copy the Web app URL. It ends in `/exec`.
5. Open that URL in a browser with `?steps=123` added to the end. It should say "Added". Then delete that row from the Steps tab.

Keep this URL private too. Anyone who has it can write steps to your sheet and read your backup.

**The backup, in Fitlog:**

1. Open **Settings > Backup**, paste the `/exec` URL and tap **Connect**.
2. Wait for "Everything is saved". A new sheet called **Fitlog backup** appears in your Google Drive. Only you can open it, and you don't need to edit it.

From then on, changes are sent there a few seconds after you make them. On a new phone or a fresh install, paste the same URL in the same place to bring your data back.

The backup is new, so keep saving a file now and then as well.

If you set up the script before the backup existed, Fitlog shows **Update script** next to Backup. Open it and follow the steps there. Your URL stays the same.

**The Shortcut, in the iPhone Shortcuts app:**

1. Make a new shortcut called **Fitlog steps**.
2. Add **Find Health Samples**: Type is Steps, Start Date is Today.
3. Add **Calculate Statistics**: Sum of Health Samples.
4. Add **Format Date**: Current Date, custom format `yyyy-MM-dd`.
5. Add **Get Contents of URL**: your `/exec` URL, then `?steps=`, the Sum, `&date=`, and the Formatted Date.
6. Run it once and allow access to Health.

**Make it automatic:** open **Automation > New > Time of Day**, pick a time, choose **Fitlog steps** and set it to **Run Immediately**. Add two or three times a day. A run can be skipped while the phone is locked. The next one catches up, because it always sends the day's total.

Fitlog estimates burned calories from your steps. To send the real number from Apple Health instead, find Active Energy samples the same way, take the Sum, and add `&active=` and that Sum to the URL. Burned calories are added to your daily target. Change how much under **Settings > Burned calories**.

## If something doesn't work

| What you see | Try this |
|---|---|
| "No nutrition table found" | Take that photo closer, flat and without glare |
| The link shows a 404 | Wait a minute, check the capital F, and check that Pages uses the `/docs` folder |
| "Got a sign-in page instead of data" | Set the sheet to **Anyone with the link** |
| A Log row doesn't show up | Check that the food's name and brand match the Foods tab, and that the date is `YYYY-MM-DD` |
| Steps don't arrive | Open the script URL with `?steps=123`. If it asks you to sign in, set access to **Anyone** and deploy again |
| The app is empty after a change | You're probably on a new icon or link. In **Settings > Backup**, paste your `/exec` URL or use **Restore from a file** |
| Backup says "Not saving" | Check that the URL ends in `/exec` and that access is set to **Anyone** |

## Food data

- Your own foods and meals come first.
- IFCT 2017 (Indian Food Composition Tables): 542 raw ingredients, included in the app and available offline. It has no cooked dishes, so build those under **Saved > My meals**.
- Open Food Facts and USDA FoodData Central are searched online. USDA uses a shared demo key with an hourly limit.

## Changing the code

```sh
cd app
npm install
npm run dev      # run it locally
npm run build    # writes ../docs; commit and push docs/ to update your app
```
