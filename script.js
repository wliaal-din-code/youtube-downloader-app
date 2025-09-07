const form = document.getElementById('url-form');
const urlInput = document.getElementById('url-input');
const loader = document.getElementById('loader');
const resultsDiv = document.getElementById('results');
const errorMessageDiv = document.getElementById('error-message');

// Initialize FFmpeg
const { createFFmpeg, fetchFile } = FFmpeg;
const ffmpeg = createFFmpeg({ 
    log: true,
    corePath: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js',
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const videoURL = urlInput.value.trim();

    if (!videoURL) {
        showError("الرجاء إدخال رابط الفيديو.");
        return;
    }

    loader.classList.remove('hidden');
    resultsDiv.classList.add('hidden');
    errorMessageDiv.classList.add('hidden');
    resultsDiv.innerHTML = '';

    try {
        const response = await fetch(`/videoInfo?url=${encodeURIComponent(videoURL)}`);
        const data = await response.json();

        if (data.success) {
            displayResults(data);
        } else {
            showError(data.error);
        }

    } catch (error) {
        showError("حدث خطأ غير متوقع. تأكد من أن الخادم يعمل.");
        console.error('Fetch Error:', error);
    } finally {
        loader.classList.add('hidden');
    }
});

function displayResults(data) {
    resultsDiv.innerHTML = '';
    resultsDiv.classList.remove('hidden');

    const videoInfoHTML = `
        <div class="video-info">
            <img src="${data.thumbnail}" alt="Video Thumbnail">
            <h2>${data.title}</h2>
        </div>
    `;
    resultsDiv.innerHTML += videoInfoHTML;

    const table = document.createElement('table');
    table.className = 'formats-table';
    table.innerHTML = `
        <thead>
            <tr>
                <th>الجودة</th>
                <th>الصيغة</th>
                <th>النوع</th>
                <th>تحميل</th>
            </tr>
        </thead>
        <tbody></tbody>
    `;
    const tbody = table.querySelector('tbody');

    const bestAudio = data.formats.find(f => f.hasAudio && !f.hasVideo && f.container === 'm4a');

    data.formats.forEach(format => {
        if (!format.hasVideo) return;

        const row = tbody.insertRow();
        const type = format.hasAudio ? 'فيديو + صوت' : 'فيديو فقط';
        const suggestedFilename = `${data.title} - ${format.qualityLabel}.${format.container}`;

        let downloadButtonHTML;
        if (format.hasAudio) {
            downloadButtonHTML = `<a href="${format.url}" class="download-btn" download="${suggestedFilename}">تنزيل مباشر</a>`;
        } else if (bestAudio) {
            downloadButtonHTML = `<button class="download-btn merge-btn" data-video-url="${format.url}" data-audio-url="${bestAudio.url}" data-filename="${suggestedFilename}">تنزيل ودمج (سريع)</button>`;
        } else {
            downloadButtonHTML = '<span>لا يوجد صوت للدمج</span>';
        }

        row.innerHTML = `
            <td>${format.qualityLabel || 'N/A'}</td>
            <td>${format.container || 'N/A'}</td>
            <td>${type}</td>
            <td class="download-cell">${downloadButtonHTML}</td>
        `;
    });

    resultsDiv.appendChild(table);

    document.querySelectorAll('.merge-btn').forEach(button => {
        button.addEventListener('click', handleClientSideMerge);
    });
}

async function handleClientSideMerge(event) {
    const button = event.target;
    const downloadCell = button.closest('.download-cell');

    const videoUrl = button.dataset.videoUrl;
    const audioUrl = button.dataset.audioUrl;
    const filename = button.dataset.filename;

    try {
        downloadCell.innerHTML = '<p>جاري التحميل والدمج... (يتم في متصفحك)</p>';

        // Load ffmpeg if not loaded
        if (!ffmpeg.isLoaded()) {
            await ffmpeg.load();
        }

        // Update progress
        ffmpeg.setProgress(({ ratio }) => {
            downloadCell.innerHTML = `<p>الدمج: ${(ratio * 100).toFixed(0)}%</p>`;
        });

        // Fetch files
        downloadCell.innerHTML = '<p>جاري تحميل الفيديو...</p>';
        const videoData = await fetchFile(videoUrl);
        
        downloadCell.innerHTML = '<p>جاري تحميل الصوت...</p>';
        const audioData = await fetchFile(audioUrl);

        // Write files to FFmpeg's virtual memory
        ffmpeg.FS('writeFile', 'video.mp4', videoData);
        ffmpeg.FS('writeFile', 'audio.m4a', audioData);

        // Run the merge command
        await ffmpeg.run('-i', 'video.mp4', '-i', 'audio.m4a', '-c', 'copy', 'output.mp4');

        // Read the result
        const data = ffmpeg.FS('readFile', 'output.mp4');

        // Create a download link and trigger download
        const url = URL.createObjectURL(new Blob([data.buffer], { type: 'video/mp4' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        downloadCell.innerHTML = `<p style="color: green;">اكتمل التحميل!</p>`;

    } catch (error) {
        console.error("Client-side merge failed:", error);
        downloadCell.innerHTML = `<p style="color: red;">فشل الدمج. الرجاء المحاولة مرة أخرى.</p>`;
    }
}

function showError(message) {
    errorMessageDiv.textContent = message;
    errorMessageDiv.classList.remove('hidden');
    resultsDiv.classList.add('hidden');
}
