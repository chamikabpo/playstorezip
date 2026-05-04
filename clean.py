import re
import sys

def clean_html(file_path, out_path):
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    # 4. Remove HTTrack comments
    content = re.sub(r'<!--\s*Mirrored from.*?-->', '', content, flags=re.IGNORECASE | re.DOTALL)
    content = re.sub(r'<!--\s*(/?Added by HTTrack)\s*-->', '', content, flags=re.IGNORECASE)

    # 3. Remove Google verification tags
    content = re.sub(r'<meta[^>]*name=["\']google-site-verification["\'][^>]*>', '', content, flags=re.IGNORECASE)

    # Domains to remove
    bad_domains = [
        'google.com',
        'gstatic.com',
        'doubleclick.net',
        'googletagmanager.com',
        'google-analytics.com',
        'play.google.com'
    ]
    domain_pattern = '|'.join(re.escape(d) for d in bad_domains)

    # Remove script tags that have a src pointing to bad domains
    # <script ... src="...google.com..." ...></script>
    script_src_pattern = re.compile(
        r'<script[^>]*src=["\'][^"\']*(?:' + domain_pattern + r')[^"\']*["\'][^>]*>.*?</script>',
        re.IGNORECASE | re.DOTALL
    )
    content = script_src_pattern.sub('', content)

    # Remove link tags that point to bad domains (like preconnect or stylesheets)
    link_href_pattern = re.compile(
        r'<link[^>]*href=["\'][^"\']*(?:' + domain_pattern + r')[^"\']*["\'][^>]*>',
        re.IGNORECASE
    )
    content = link_href_pattern.sub('', content)

    # Remove inline scripts that contain bad domains or service worker registrations
    # Or tracking code
    inline_script_pattern = re.compile(r'<script([^>]*)>(.*?)</script>', re.IGNORECASE | re.DOTALL)
    
    def inline_script_replacer(match):
        attrs = match.group(1)
        script_content = match.group(2)
        
        # Check if it contains service worker registration
        if 'serviceWorker' in script_content and 'register' in script_content:
            return ''
            
        # Check if it contains any bad domains
        for domain in bad_domains:
            if domain in script_content:
                return ''
                
        # Check for WIZ_global_data which is Google Play specific data that contains lots of tracking
        if 'WIZ_global_data' in script_content:
            return ''
            
        # Check for Google Analytics
        if 'gtag' in script_content or 'ga(' in script_content or 'dataLayer' in script_content:
            return ''
            
        return match.group(0)

    content = inline_script_pattern.sub(inline_script_replacer, content)

    # Remove any stray base tags that might point to play.google.com
    base_pattern = re.compile(r'<base[^>]*href=["\'][^"\']*(?:' + domain_pattern + r')[^"\']*["\'][^>]*>', re.IGNORECASE)
    content = base_pattern.sub('', content)

    # Remove iframe trackers if any
    iframe_pattern = re.compile(r'<iframe[^>]*src=["\'][^"\']*(?:' + domain_pattern + r')[^"\']*["\'][^>]*>.*?</iframe>', re.IGNORECASE | re.DOTALL)
    content = iframe_pattern.sub('', content)
    
    # Remove img trackers (pixels)
    img_pattern = re.compile(r'<img[^>]*src=["\'][^"\']*(?:' + domain_pattern + r')[^"\']*["\'][^>]*>', re.IGNORECASE)
    content = img_pattern.sub('', content)

    with open(out_path, 'w', encoding='utf-8') as f:
        f.write(content)
        
    print("Done")

if __name__ == '__main__':
    clean_html(sys.argv[1], sys.argv[2])
