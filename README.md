# mindX VEX GO Studio

Next.js web shell with the VEXcode GO editor extracted from the supplied APK.
The prepared editor assets are included in `public/editor`, so cloning this
repository does not require the APK.

## Chạy trên Windows

Cài Node.js kèm npm, sau đó nhấp đúp vào [Chay-MindX.cmd](./Chay-MindX.cmd)
trong thư mục chứa `package.json`. Lần đầu, nếu chưa có Next.js, file sẽ
chạy `npm install` trước khi khởi động dự án và mở [localhost:3100](http://localhost:3100/).

Giữ cửa sổ CMD mở khi sử dụng. Nhấn **Ctrl+C** trong cửa sổ đó để dừng server.
Nếu cổng 3100 đang được sử dụng, file chỉ mở địa chỉ trên. Hãy kiểm tra ứng dụng
đang chiếm cổng nếu trình duyệt hiển thị trang khác.

## Run locally

Requires Node.js 20.9 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3100/studio.

For a production build:

```sh
npm run build
npm start
```

## Controls

Create functions in **My Blocks → Make a Block**, then use **Controls** to
assign keys. **Dock** toggles the key bar; its collapse button hides it.
Bindings are saved in the current browser. Enable controls before running
functions. Escape and Stop request a stop.

After a function returns, continuous commands such as **drive forward** keep
their device state. Use a drivetrain stop block or the controller's **Stop**
button to stop motion. Finishing a function unlocks the controls without sending
an extra hardware stop command.

The editor defaults to English, without a language selector. Share and Feedback
are omitted from the toolbar. Editing is available on desktop and mobile;
robot connectivity requires Web Bluetooth and a secure context (HTTPS or
localhost). Physical robot execution has not been verified.

See [the device compatibility matrix](docs/compatibility.md) for tested browser
layouts, connection limits, and local verification commands.

## Editor adaptations

**File → Auto save** saves changes in the current browser every two seconds and
when the page is hidden. It is enabled by default; the choice persists. Reopening
the studio restores the most recent local project, including its robot settings.
Use **File → Save To Your Device** for a portable project file. Browser storage
does not sync across devices and clearing site data removes the local copy.

`scripts/prepare-editor.mjs` reproduces the vendor bundle adaptations from
`apk-extracted/assets/webapp` when the original APK has been extracted locally.
This is optional for normal development and builds. APKs, extracted originals,
dependencies and local test artifacts are excluded from Git.

The bundled editor retains its original VEXcode third-party notices and assets.
