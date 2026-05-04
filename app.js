const stationSearch = document.getElementById('station-search');
const stationsListContainer = document.getElementById('stations-list-container');
const favsListContainer = document.getElementById('favs-list-container');
const discoverContainer = document.getElementById('discover-container');
const allGenresContainer = document.getElementById('all-genres-container');
const genreCarousel = document.getElementById('genre-carousel');
const audioPlayer = document.getElementById('audio-player');
const playPauseBtn = document.getElementById('play-pause-mobile');
const heroPlayBtn = document.getElementById('hero-play');
const fsPlayBtn = document.getElementById('fs-play');
const nowTitle = document.getElementById('now-title');
const nowCountry = document.getElementById('now-country');
const playerArtSmall = document.getElementById('player-art-small');
const fsArt = document.getElementById('fs-art');
const fsTitle = document.getElementById('fs-title');
const fsCountry = document.getElementById('fs-country');
const fsFavBtn = document.getElementById('fs-fav-btn');
const fsBitrate = document.getElementById('fs-bitrate');
const fullscreenPlayer = document.getElementById('fullscreen-player');
const expandTrigger = document.getElementById('expand-trigger');
const closeFs = document.getElementById('close-fs');
const fxBtn = document.getElementById('fs-fx-btn');
const fxModal = document.getElementById('fx-modal');
const fxOverlay = document.getElementById('fx-overlay');
const volumeSlider = document.getElementById('volume-slider');
const listLabel = document.getElementById('list-label');

const API_BASE = "https://de1.api.radio-browser.info/json/stations/search";
const GENRE_API = "https://de1.api.radio-browser.info/json/tags";
let currentStation = null;
let stationList = [];
let favorites = JSON.parse(localStorage.getItem('radio_favs') || '[]');
let currentPage = 'home-page';
let availableGenres = [];

const GENRE_ICONS = {
    'lofi': { icon: 'fas fa-moon', color: '#667eea' },
    'jazz': { icon: 'fas fa-music', color: '#764ba2' },
    'rock': { icon: 'fas fa-guitar', color: '#f093fb' },
    'pop': { icon: 'fas fa-star', color: '#4facfe' },
    'dance': { icon: 'fas fa-fire', color: '#fa709a' },
    'classical': { icon: 'fas fa-violin', color: '#a18cd1' },
    'hip hop': { icon: 'fas fa-headphones', color: '#ff9a9e' },
    'electronic': { icon: 'fas fa-bolt', color: '#43e97b' },
    'country': { icon: 'fas fa-hat-cowboy', color: '#f6d365' },
    'blues': { icon: 'fas fa-cloud', color: '#5ee7df' },
    'reggae': { icon: 'fas fa-leaf', color: '#96e6a1' },
    'metal': { icon: 'fas fa-skull-crossbones', color: '#d4fc79' },
    'bollywood': { icon: 'fas fa-film', color: '#ff6b6b' },
    'hindi': { icon: 'fas fa-film', color: '#ff6b6b' },
    'indian': { icon: 'fas fa-om', color: '#ffa07a' },
    'chill': { icon: 'fas fa-couch', color: '#88d8b0' },
    'ambient': { icon: 'fas fa-cloud-moon', color: '#a8e6cf' },
    'trance': { icon: 'fas fa-brain', color: '#dcedc1' },
    'house': { icon: 'fas fa-home', color: '#ffd3b6' }
};

// --- Web Audio API & Analyser ---
let audioCtx;
let source;
let analyser;
let dataArray;
let gainNode;
let bassFilter;
let trebleFilter;

function initAudioContext() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    source = audioCtx.createMediaElementSource(audioPlayer);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    const bufferLength = analyser.frequencyBinCount;
    dataArray = new Uint8Array(bufferLength);
    gainNode = audioCtx.createGain();
    bassFilter = audioCtx.createBiquadFilter();
    bassFilter.type = "lowshelf";
    bassFilter.frequency.value = 200;
    bassFilter.gain.value = 0;
    trebleFilter = audioCtx.createBiquadFilter();
    trebleFilter.type = "highshelf";
    trebleFilter.frequency.value = 3000;
    trebleFilter.gain.value = 0;
    source.connect(analyser);
    analyser.connect(bassFilter);
    bassFilter.connect(trebleFilter);
    trebleFilter.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    gainNode.gain.value = volumeSlider.value;
}

volumeSlider.oninput = () => {
    if (gainNode) gainNode.gain.value = volumeSlider.value;
    else audioPlayer.volume = volumeSlider.value;
};

document.querySelectorAll('.fx-option').forEach(opt => {
    opt.onclick = () => {
        initAudioContext();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        document.querySelectorAll('.fx-option').forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        const effect = opt.getAttribute('data-fx');
        bassFilter.gain.value = 0;
        trebleFilter.gain.value = 0;
        if (effect === 'bass') bassFilter.gain.value = 15;
        else if (effect === 'clear') { trebleFilter.gain.value = 12; bassFilter.gain.value = -5; }
        else if (effect === 'cinema') { bassFilter.gain.value = 10; trebleFilter.gain.value = 5; }
        fxOverlay.onclick();
    };
});

// --- Navigation ---
function showPage(pageId) {
    currentPage = pageId;
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    const targetPage = document.getElementById(pageId);
    if (targetPage) targetPage.style.display = 'block';
    document.querySelectorAll('.nav-link').forEach(l => {
        l.classList.toggle('active', l.getAttribute('data-page') === pageId);
    });
    document.querySelectorAll('.sidebar-link').forEach(l => {
        l.classList.toggle('active', l.getAttribute('data-page') === pageId);
    });
    if (pageId === 'favorites-page') displayStations(favorites, favsListContainer);
    if (pageId === 'genres-page') populateAllGenres();
    if (pageId === 'discover-page') loadDiscover();
}

document.querySelectorAll('.nav-link').forEach(link => {
    link.onclick = (e) => { e.preventDefault(); showPage(link.getAttribute('data-page')); };
});
document.querySelectorAll('.sidebar-link').forEach(link => {
    link.onclick = (e) => { e.preventDefault(); showPage(link.getAttribute('data-page')); };
});

document.getElementById('sidebar-discover').onclick = (e) => { e.preventDefault(); showPage('discover-page'); };

// --- Genre Carousel ---
let validatedGenres = [];
let genreStationCache = {};

async function fetchAvailableGenres() {
    try {
        const res = await fetch(`${GENRE_API}?limit=100&order=stationcount&reverse=true`);
        const tags = await res.json();
        availableGenres = tags
            .filter(t => t.stationcount > 3)
            .map(t => t.name.toLowerCase());
    } catch {
        availableGenres = Object.keys(GENRE_ICONS);
    }
}

function getGenreInfo(genreName) {
    const lower = genreName.toLowerCase();
    return GENRE_ICONS[lower] || { icon: 'fas fa-music', color: '#' + Math.floor(Math.random()*16777215).toString(16).padStart(6,'0') };
}

async function validateGenre(genre) {
    if (genreStationCache[genre] !== undefined) return genreStationCache[genre];
    try {
        const res = await fetch(`${API_BASE}?limit=1&hidebroken=true&tag=${encodeURIComponent(genre)}`);
        const stations = await res.json();
        const hasStations = stations.length > 0;
        genreStationCache[genre] = hasStations;
        return hasStations;
    } catch {
        genreStationCache[genre] = false;
        return false;
    }
}

async function populateGenreCarousel() {
    genreCarousel.innerHTML = '';
    
    // Popular genres known to have stations
    const popularGenres = [
        { tag: 'pop', display: 'Pop' },
        { tag: 'rock', display: 'Rock' },
        { tag: 'jazz', display: 'Jazz' },
        { tag: 'electronic', display: 'Electronic' },
        { tag: 'dance', display: 'Dance' },
        { tag: 'lofi', display: 'Lofi' },
        { tag: 'chill', display: 'Chill' },
        { tag: 'classical', display: 'Classical' },
        { tag: 'hip hop', display: 'Hip Hop' },
        { tag: 'metal', display: 'Metal' }
    ];
    
    for (const genre of popularGenres) {
        const hasStations = await validateGenre(genre.tag);
        if (!hasStations) continue;
        
        const info = getGenreInfo(genre.tag);
        const card = document.createElement('div');
        card.className = 'genre-card';
        card.style.background = `linear-gradient(135deg, ${info.color}, ${info.color}88)`;
        card.innerHTML = `<i class="${info.icon}"></i><span>${genre.display}</span>`;
        card.onclick = () => { showPage('home-page'); fetchStationsByGenre(genre.tag); };
        genreCarousel.appendChild(card);
        validatedGenres.push(genre.tag);
    }
    
    // Populate languages carousel
    const langsCarousel = document.getElementById('languages-carousel');
    if (langsCarousel) {
        langsCarousel.innerHTML = '';
        const languages = [
            { name: 'Hindi', tag: 'hindi', icon: 'fas fa-language', color: '#ff6b6b' },
            { name: 'Punjabi', tag: 'punjabi', icon: 'fas fa-guitar', color: '#ffa07a' },
            { name: 'Tamil', tag: 'tamil', icon: 'fas fa-music', color: '#98d8c8' },
            { name: 'Telugu', tag: 'telugu', icon: 'fas fa-film', color: '#f7dc6f' },
            { name: 'Bengali', tag: 'bengali', icon: 'fas fa-book', color: '#bb8fce' },
            { name: 'English', tag: 'english', icon: 'fas fa-globe', color: '#85c1e9' }
        ];
        for (const lang of languages) {
            const hasStations = await validateGenre(lang.tag);
            if (!hasStations) continue;
            
            const card = document.createElement('div');
            card.className = 'genre-card';
            card.style.background = `linear-gradient(135deg, ${lang.color}, ${lang.color}88)`;
            card.innerHTML = `<i class="${lang.icon}"></i><span>${lang.name}</span>`;
            card.onclick = () => { showPage('home-page'); fetchStationsByGenre(lang.tag); };
            langsCarousel.appendChild(card);
        }
    }
}

async function populateAllGenres() {
    allGenresContainer.innerHTML = '';
    const bollywoodGenres = document.getElementById('bollywood-genres');
    if (bollywoodGenres) {
        bollywoodGenres.innerHTML = '';
        const indianGenres = ['bollywood', 'hindi', 'indian', 'punjabi'];
        for (const genre of indianGenres) {
            const hasStations = await validateGenre(genre);
            if (!hasStations) continue;
            const info = getGenreInfo(genre);
            const card = document.createElement('div');
            card.className = 'genre-card';
            card.style.background = `linear-gradient(135deg, ${info.color}, ${info.color}88)`;
            card.innerHTML = `<i class="${info.icon}"></i><span>${genre.charAt(0).toUpperCase() + genre.slice(1)}</span>`;
            card.onclick = () => { showPage('home-page'); fetchStationsByGenre(genre); };
            bollywoodGenres.appendChild(card);
        }
    }
    
    const allGenres = ['pop', 'rock', 'jazz', 'electronic', 'classical', 'hip hop', 'dance', 'chill', 'blues', 'country', 'reggae', 'metal', 'trance', 'ambient', 'lofi'];
    for (const genre of allGenres) {
        const hasStations = await validateGenre(genre);
        if (!hasStations) continue;
        
        const info = getGenreInfo(genre);
        const card = document.createElement('div');
        card.className = 'discover-card';
        card.style.background = `linear-gradient(135deg, ${info.color}33, ${info.color}11)`;
        card.style.borderLeft = `4px solid ${info.color}`;
        card.innerHTML = `
            <div style="font-size:24px; color:${info.color}"><i class="${info.icon}"></i></div>
            <div class="discover-info">
                <h3>${genre.charAt(0).toUpperCase() + genre.slice(1)}</h3>
                <p>Browse ${genre} stations</p>
            </div>
        `;
        card.onclick = () => { showPage('home-page'); fetchStationsByGenre(genre); };
        allGenresContainer.appendChild(card);
    }
}

async function fetchStationsByGenre(genre) {
    stationsListContainer.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim)">Searching for stations...</div>';
    listLabel.innerHTML = `🎸 ${genre.charAt(0).toUpperCase() + genre.slice(1)} Stations`;
    showPage('home-page');
    
    try {
        let stations = [];
        const searchTerms = [genre, genre.toLowerCase(), genre.charAt(0).toUpperCase() + genre.slice(1)];
        
        for (const term of searchTerms) {
            const res = await fetch(`${API_BASE}?limit=30&hidebroken=true&order=clickcount&reverse=true&tag=${encodeURIComponent(term)}`);
            stations = await res.json();
            if (stations.length > 0) break;
        }
        
        if (stations.length === 0) {
            const res = await fetch(`${API_BASE}?limit=30&hidebroken=true&order=clickcount&reverse=true&name=${encodeURIComponent(genre)}`);
            stations = await res.json();
        }
        
        if (stations.length === 0) {
            stationsListContainer.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim)">No stations found for this genre. Try another.</div>';
            return;
        }
        
        stationList = stations;
        displayStations(stationList, stationsListContainer);
    } catch {
        stationsListContainer.innerHTML = '<div style="padding:20px;text-align:center;color:#ff416c">Signal lost.</div>';
    }
}

// --- Discover Page ---
async function loadDiscover() {
    discoverContainer.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim)">Loading trending stations...</div>';
    try {
        const res = await fetch(`${API_BASE}?limit=20&hidebroken=true&order=clickcount&reverse=true`);
        const stations = await res.json();
        displayStations(stations, discoverContainer);
    } catch {
        discoverContainer.innerHTML = '<div style="padding:20px;text-align:center;color:#ff416c">Failed to load.</div>';
    }
}

// --- Core Logic ---
async function fetchBollywoodStations() {
    const container = document.getElementById('bollywood-stations');
    container.innerHTML = '<div style="padding:12px;text-align:center;color:var(--text-dim);font-size:12px">Loading Bollywood...</div>';
    try {
        let stations = [];
        const searchTerms = ['bollywood', 'hindi', 'bollywood music', 'hindi songs'];
        
        for (const term of searchTerms) {
            const res = await fetch(`${API_BASE}?limit=10&hidebroken=true&order=clickcount&reverse=true&tag=${encodeURIComponent(term)}`);
            stations = await res.json();
            if (stations.length > 0) break;
        }
        
        if (stations.length === 0) {
            container.innerHTML = '';
            document.getElementById('bollywood-section').style.display = 'none';
            return;
        }
        
        displayStations(stations, container);
        genreStationCache['bollywood'] = true;
        genreStationCache['hindi'] = true;
    } catch {
        container.innerHTML = '';
        document.getElementById('bollywood-section').style.display = 'none';
    }
}

async function fetchStations(query = '', isTag = false) {
    stationsListContainer.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim)">Tuning in...</div>';
    listLabel.innerHTML = query ? `🎸 ${query} Stations` : '🌍 Top Stations';
    showPage('home-page');
    let url = `${API_BASE}?limit=30&hidebroken=true&order=clickcount&reverse=true`;
    if (query) url += isTag ? `&tag=${encodeURIComponent(query)}` : `&name=${encodeURIComponent(query)}`;
    try {
        const response = await fetch(url);
        stationList = await response.json();
        displayStations(stationList, stationsListContainer);
    } catch {
        stationsListContainer.innerHTML = '<div style="padding:20px;text-align:center;color:#ff416c">Signal lost.</div>';
    }
}

function displayStations(stations, container) {
    container.innerHTML = '';
    stations.forEach((station, index) => {
        const card = document.createElement('div');
        card.className = 'station-card';
        if (currentStation && currentStation.stationuuid === station.stationuuid) card.classList.add('active');
        const logo = station.favicon || 'https://via.placeholder.com/50?text=Radio';
        const tags = station.tags ? station.tags.split(',').slice(0, 2).join(', ') : '';
        card.innerHTML = `
            <div class="station-index">${index < 9 ? '0' : ''}${index + 1}</div>
            <img src="${logo}" class="station-logo-small" onerror="this.src='https://via.placeholder.com/50?text=Radio'">
            <div class="station-info">
                <div class="station-name">${station.name}</div>
                <div class="station-tags">${station.country}${tags ? ' • ' + tags : ''}</div>
            </div>
            <div class="station-meta">
                <span><i class="fas fa-signal"></i> ${station.bitrate || 128}k</span>
            </div>
        `;
        card.onclick = () => playStation(station, stations);
        container.appendChild(card);
    });
}

function playStation(station, listContext) {
    initAudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    currentStation = station;
    stationList = listContext;
    nowTitle.innerText = station.name;
    nowCountry.innerText = station.country;
    playerArtSmall.src = station.favicon || 'https://via.placeholder.com/150?text=Radio';
    fsTitle.innerText = station.name;
    fsCountry.innerText = station.country;
    fsArt.src = station.favicon || 'https://via.placeholder.com/150?text=Radio';
    fsBitrate.innerText = (station.bitrate || 128) + 'kbps';
    checkFavoriteState();
    const hue = (station.name.length * 15) % 360;
    document.documentElement.style.setProperty('--theme-color', `hsl(${hue}, 60%, 30%)`);
    audioPlayer.crossOrigin = "anonymous";
    audioPlayer.src = station.url_resolved || station.url;
    audioPlayer.play().then(() => updatePlayState(true)).catch(() => updatePlayState(false));
}

function updatePlayState(isPlaying) {
    const icon = isPlaying ? 'fa-pause' : 'fa-play';
    playPauseBtn.innerHTML = `<i class="fas ${icon}"></i>`;
    heroPlayBtn.innerHTML = `<i class="fas ${icon}"></i>`;
    fsPlayBtn.innerHTML = `<i class="fas ${icon}"></i>`;
    if (isPlaying) fsArt.classList.add('playing');
    else fsArt.classList.remove('playing');
}

// --- Favorites ---
function checkFavoriteState() {
    if(!currentStation) return;
    const isFav = favorites.some(f => f.stationuuid === currentStation.stationuuid);
    fsFavBtn.innerHTML = isFav ? '<i class="fas fa-heart"></i>' : '<i class="far fa-heart"></i>';
    fsFavBtn.classList.toggle('active', isFav);
}

fsFavBtn.onclick = () => {
    const index = favorites.findIndex(f => f.stationuuid === currentStation.stationuuid);
    if (index > -1) favorites.splice(index, 1);
    else favorites.push(currentStation);
    localStorage.setItem('radio_favs', JSON.stringify(favorites));
    checkFavoriteState();
    if (currentPage === 'favorites-page') displayStations(favorites, favsListContainer);
};

// --- Player Controls ---
playPauseBtn.onclick = () => {
    if (!audioPlayer.src) return;
    if (audioPlayer.paused) {
        if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
        audioPlayer.play();
    } else audioPlayer.pause();
    updatePlayState(!audioPlayer.paused);
};
fsPlayBtn.onclick = playPauseBtn.onclick;
heroPlayBtn.onclick = playPauseBtn.onclick;

document.getElementById('fs-next').onclick = () => {
    let idx = stationList.findIndex(s => s.stationuuid === currentStation.stationuuid);
    if (idx === -1 || idx === stationList.length - 1) idx = -1;
    playStation(stationList[idx + 1], stationList);
};

document.getElementById('fs-prev').onclick = () => {
    let idx = stationList.findIndex(s => s.stationuuid === currentStation.stationuuid);
    if (idx <= 0) idx = stationList.length;
    playStation(stationList[idx - 1], stationList);
};

// --- Modals ---
expandTrigger.onclick = () => fullscreenPlayer.classList.add('active');
closeFs.onclick = () => fullscreenPlayer.classList.remove('active');
fxBtn.onclick = () => { fxModal.classList.add('active'); fxOverlay.classList.add('active'); };
fxOverlay.onclick = () => { fxModal.classList.remove('active'); fxOverlay.classList.remove('active'); };

// --- Real-Time Visualizer ---
const canvases = [document.getElementById('real-eq'), document.getElementById('fs-real-eq')];
function draw() {
    requestAnimationFrame(draw);
    if (audioPlayer.paused || !analyser) return;
    analyser.getByteFrequencyData(dataArray);
    canvases.forEach(canvas => {
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const barWidth = 6;
        const gap = 4;
        const count = Math.floor(canvas.width / (barWidth + gap));
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--sp-green');
        for (let i = 0; i < count; i++) {
            const dataIndex = Math.floor(i * (dataArray.length / count));
            const value = dataArray[dataIndex];
            const h = (value / 255) * canvas.height * 0.9;
            ctx.fillRect(i * (barWidth + gap), canvas.height - h, barWidth, h);
        }
    });
}
draw();

// --- Search ---
stationSearch.onkeypress = (e) => {
    if (e.key === 'Enter') {
        showPage('home-page');
        fetchStations(stationSearch.value.trim());
    }
};

document.getElementById('random-station').onclick = async () => {
    const res = await fetch(`${API_BASE}?limit=1&hidebroken=true&order=random`);
    const stations = await res.json();
    if (stations.length) playStation(stations[0], stationList);
};

// --- Init ---
fetchAvailableGenres().then(() => {
    populateGenreCarousel();
});
fetchBollywoodStations();
fetchStations();
