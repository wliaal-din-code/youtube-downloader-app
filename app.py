import yt_dlp
import requests
from flask import Flask, jsonify, render_template, request, Response

# تهيئة تطبيق فلاسك
app = Flask(__name__)

# المسار الرئيسي للموقع
@app.route('/')
def index():
    return render_template('index.html')

# مسار جلب معلومات الفيديو
@app.route('/videoInfo')
def video_info():
    video_url = request.args.get('url')
    if not video_url:
        return jsonify({'success': False, 'error': 'لم يتم توفير رابط.'}), 400

    ydl_opts = {'quiet': True, 'no_warnings': True}
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(video_url, download=False)
            title = info.get('title', 'N/A')
            thumbnail = info.get('thumbnail', '')
            formats_list = []
            for f in info.get('formats', []):
                if f.get('url'):
                    formats_list.append({
                        'qualityLabel': f.get('format_note', f.get('resolution')),
                        'container': f.get('ext'),
                        'url': f.get('url'),
                        'hasVideo': f.get('vcodec') != 'none',
                        'hasAudio': f.get('acodec') != 'none'
                    })
            return jsonify({
                'success': True,
                'title': title,
                'thumbnail': thumbnail,
                'formats': formats_list
            })
    except Exception as e:
        print(f"Error fetching video info: {e}")
        return jsonify({'success': False, 'error': "حدث خطأ أثناء جلب معلومات الفيديو."}), 500

# <<<--- ✅ المسار الجديد الذي يعمل كوسيط (بروكسي) --->>>
@app.route('/proxy')
def proxy():
    url = request.args.get('url')
    if not url:
        return "No URL provided", 400
    
    try:
        # استخدام stream=True لتحميل الملف بشكل تدريجي وليس دفعة واحدة
        req = requests.get(url, stream=True)
        # إرجاع استجابة متدفقة للمتصفح
        return Response(req.iter_content(chunk_size=1024*1024), content_type=req.headers['content-type'])
    except Exception as e:
        print(f"Proxy error: {e}")
        return "Failed to fetch content", 500

if __name__ == '__main__':
    app.run(debug=True)