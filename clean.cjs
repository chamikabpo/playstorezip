const fs = require('fs');

function cleanHtml(filePath, outPath) {
    let content = fs.readFileSync(filePath, 'utf8');

    // 4. Remove HTTrack comments
    content = content.replace(/<!--\s*Mirrored from[\s\S]*?-->/gi, '');
    content = content.replace(/<!--\s*\/?Added by HTTrack\s*-->/gi, '');

    // 3. Remove Google verification tags
    content = content.replace(/<meta[^>]*name=["']google-site-verification["'][^>]*>/gi, '');

    // Domains to remove from scripts/links but NOT from within data strings
    const badDomains = [
        'doubleclick.net',
        'googletagmanager.com',
        'google-analytics.com'
    ];
    
    const domainPattern = badDomains.map(d => d.replace(/\./g, '\\.')).join('|');

    // Remove script tags that have a src pointing to tracking domains
    const scriptSrcRegex = new RegExp(`<script[^>]*src=["'][^"']*(?:${domainPattern})[^"']*["'][^>]*>[\\s\\S]*?<\\/script>`, 'gi');
    content = content.replace(scriptSrcRegex, '');

    // Remove link tags that point to tracking domains
    const linkHrefRegex = new RegExp(`<link[^>]*href=["'][^"']*(?:${domainPattern})[^"']*["'][^>]*>`, 'gi');
    content = content.replace(linkHrefRegex, '');

    // Remove inline scripts that contain tracking or service worker registrations
    const inlineScriptRegex = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
    
    content = content.replace(inlineScriptRegex, (match, attrs, scriptContent) => {
        // Check for service worker registration
        if (scriptContent.includes('serviceWorker') && scriptContent.includes('register')) {
            return '';
        }
        
        // Check for tracking domains
        for (const domain of badDomains) {
            if (scriptContent.includes(domain)) {
                return '';
            }
        }
        
        // Check for Google Analytics specifically
        if (scriptContent.includes('gtag') || scriptContent.includes('ga(') || scriptContent.includes('dataLayer')) {
            return '';
        }
        
        return match;
    });

    // Remove iframe trackers
    const iframeRegex = new RegExp(`<iframe[^>]*src=["'][^"']*(?:${domainPattern})[^"']*["'][^>]*>[\\s\\S]*?<\\/iframe>`, 'gi');
    content = content.replace(iframeRegex, '');
    
    // Remove img trackers (pixels)
    const imgRegex = new RegExp(`<img[^>]*src=["'][^"']*(?:${domainPattern})[^"']*["'][^>]*>`, 'gi');
    content = content.replace(imgRegex, '');

    // Write the cleaned content
    fs.writeFileSync(outPath, content, 'utf8');
    console.log('Done');
}

const args = process.argv.slice(2);
if (args.length >= 2) {
    cleanHtml(args[0], args[1]);
}
