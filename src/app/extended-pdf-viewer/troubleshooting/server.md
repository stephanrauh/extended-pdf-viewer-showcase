## Server configuration (MIME types)

### "Failed to load module script: Expected a JavaScript module script but the server responds with a MIME type of "text/plain"

Update your server configuration. Many servers don't recognize `*.mjs` files as JavaScript. To fix this, you have to configure the server so it sends the file with the proper MIME type (`text/javascript`). You also have to configure the new i18n files. They've got the file ending `.ftl` and need the MIME type `text/plain`.

For example, IIS requires this configuration:

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>

  <system.webServer>
  <staticContent>
    <mimeMap fileExtension=".mjs" mimeType="text/javascript" />
    <mimeMap fileExtension=".ftl" mimeType="text/plain" />
  </staticContent>
  </system.webServer>

</configuration>
```

nginx requires this configuration:

```nginx
location / {
    ...

    location ~* \.mjs$ {
                # target only *.mjs files
                # now we can safely override types since we are only
                # targeting a single file extension.
                types {
                    text/javascript mjs;
                }
            }
  }
```

AWS amplify requires this configuration in the `amplify.yaml` file:

```yaml
customHeaders:
  - pattern: '*.mjs'
    headers:
      - key: 'Content-Type'
        value: 'application/javascript'
```

Azure **Windows** App Service (IIS) requires this configuration (notice the `application/javascript` setting):

```xml
<configuration>
    <system.webServer>
        <staticContent>
            <mimeMap fileExtension=".json" mimeType="application/json" />
            <mimeMap fileExtension=".importmap" mimeType="application/importmap+json" />
            <mimeMap fileExtension=".mjs" mimeType="application/javascript" />
            <mimeMap fileExtension=".ftl" mimeType="text/html" />
        </staticContent>
        <rewrite>
            <rules>
                <rule name="Main Rule" stopProcessing="true">
                    <match url=".*" />
                    <conditions logicalGrouping="MatchAll">
                        <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
                    </conditions>
                    <action type="Rewrite" url="/" />
                </rule>
            </rules>
        </rewrite>
    </system.webServer>
</configuration>
```

Azure **Linux** App Service and **Azure Static Web Apps** ignore `web.config` entirely — it's an IIS (Windows) feature. If your `.mjs` files are still served with the wrong MIME type after deploying a `web.config`, this is why.

On **Azure Static Web Apps**, define the MIME types in `staticwebapp.config.json` (in the root of your deployed app) instead:

```json
{
  "mimeTypes": {
    ".mjs": "text/javascript",
    ".ftl": "text/plain"
  }
}
```

### "Unexpected token '<'", or "expected magic word 00 61 73 6d, found 3c 21 64 6f"

Both error messages mean the same thing: the browser has requested one of the files of the PDF viewer, but your server sent your `index.html` instead.

Most servers hosting an Angular application have a fallback route: every URL the server doesn't know is answered with the `index.html`, so the Angular router can handle deep links. The flip side is that a missing file doesn't cause a 404 error. Instead, the browser receives an HTML page starting with `<!doctype html>`:

- If the browser expects JavaScript, it stumbles over the first character: "Unexpected token '<'".
- If it expects WebAssembly (e.g. `openjpeg.wasm`, which decodes JPEG 2000 images), it misses the four bytes every WebAssembly file starts with (`00 61 73 6d`, which is `\0asm`). `3c 21 64 6f` is `<!do`, the beginning of `<!doctype html>`.
- "Expected a JavaScript module script but the server responded with a MIME type of "text/html"" usually has the same cause.

To find the missing file, open the network tab of the developer tools and look for a JavaScript or WebAssembly request whose response is an HTML page. Open its URL directly in the browser: if you see your application instead of a download, the file isn't there. Usually, the build doesn't copy the entire assets folder of ngx-extended-pdf-viewer. Make sure your `angular.json` copies it including all subfolders (such as `wasm`), as shown on the <a href="/extended-pdf-viewer/getting-started">getting started page</a>, instead of copying a list of individual files or a hand-maintained copy. If the file is there, but the URL is wrong, see "Running Angular in a context path or using a non-standard assets folder" above.

### ASP.NET Core Static Files Configuration Issue

#### Problem
You may encounter 404 errors when loading localization files (`.ftl` files) in ASP.NET Core applications, even though the files exist on the server. This typically manifests as:

- Console errors: `ERROR Error at fetchData (viewer-5.3.749.mjs:7597:13)`
- 404 errors for localization files like `assets/locale/en-US/viewer.ftl`
- PDF viewer loads correctly but localization fails

#### Symptoms
- The PDF viewer displays but console shows errors fetching `.ftl` files
- Localization files return 404 errors despite being present in the file system
- Manual download of the `.ftl` files works correctly

#### Solution
Configure ASP.NET Core's static files middleware to explicitly map the `.ftl` file extension. Add this configuration to your `Startup.cs` or `Program.cs`:

```csharp
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = new FileExtensionContentTypeProvider
    {
        Mappings = {
            [".ftl"] = "text/plain"
        }
    }
});
```

This ensures that ASP.NET Core serves `.ftl` files with the correct MIME type, allowing the PDF viewer to load localization data properly.
