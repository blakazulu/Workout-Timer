/**
 * Music Library - Verified Workout Music Collection
 *
 * This module loads curated, verified YouTube workout music organized by moods and genres.
 * All links have been verified to work and match their descriptions.
 */

// Import the song data
import songData from "./workout_music.json";
import {extractVideoId} from "../utils/youtube-search.js";

/**
 * Get playlists for a mood
 * @param {string} query - Mood query key
 * @returns {Array} Array of playlist objects with title, url, thumbnail, duration, channel
 */
export function getMoodPlaylists(query) {
  return songData[query] || [];
}

/**
 * Get songs for a genre
 * @param {string} query - Genre query key
 * @returns {Array} Array of song objects with title, url, thumbnail, duration, channel
 */
export function getGenreSongs(query) {
  return songData[query] || [];
}

/**
 * Check if a query is a mood (vs genre)
 * @param {string} query - Query to check
 * @returns {boolean} True if it's a mood query
 */
export function isMoodQuery(query) {
  const moodKeys = [
    "beast mode workout music",
    "intense workout music",
    "energetic workout music",
    "power workout music",
    "aggressive workout music",
    "pump up workout music",
    "focus workout music",
    "motivational workout music",
    "steady workout music"
  ];
  return moodKeys.includes(query);
}

/**
 * Get all available moods
 * @returns {Array} Array of mood keys
 */
export function getAllMoods() {
  return [
    "beast mode workout music",
    "intense workout music",
    "energetic workout music",
    "power workout music",
    "aggressive workout music",
    "pump up workout music",
    "focus workout music",
    "motivational workout music",
    "steady workout music"
  ];
}

/**
 * Get all available genres
 * @returns {Array} Array of genre keys
 */
export function getAllGenres() {
  return [
    "edm workout music",
    "rock workout music",
    "hip hop workout music",
    "metal workout music",
    "dubstep workout music",
    "hardstyle workout music",
    "techno workout music",
    "phonk workout music",
    "tabata workout music"
  ];
}

/**
 * Get all songs from all moods and genres
 * @returns {Array} Array of all song objects
 */
export function getAllSongs() {
  const allSongs = [];
  const allCategories = [...getAllMoods(), ...getAllGenres()];

  allCategories.forEach(category => {
    const songs = songData[category] || [];
    songs.forEach(song => {
      // Avoid duplicates by checking if URL already exists
      if (!allSongs.some(s => s.url === song.url)) {
        allSongs.push(song);
      }
    });
  });

  return allSongs;
}

/**
 * Get a random song from all available music
 * @param {string[]} [excludeVideoIds=[]] - Video IDs to skip (e.g. songs that just failed to embed)
 * @returns {Object|null} Random song object or null if no songs available
 */
export function getRandomSong(excludeVideoIds = []) {
  const exclude = new Set(Array.isArray(excludeVideoIds) ? excludeVideoIds : []);
  const allSongs = getAllSongs().filter(song => !exclude.has(extractVideoId(song.url)));
  if (allSongs.length === 0) return null;

  const randomIndex = Math.floor(Math.random() * allSongs.length);
  return allSongs[randomIndex];
}
