package com.audiofuse.sessionservice.service;

import com.audiofuse.sessionservice.model.Flag;
import com.audiofuse.sessionservice.model.FlagAction;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/** Testy jednostkowe bez kontekstu Springa: parsowanie Range i scalanie przedziałów wyciszeń. */
class AudioRangeAndStatsTest {

    @Test
    void noRangeMeansWholeFile() {
        assertNull(AudioService.parseRange(null, 100));
        assertNull(AudioService.parseRange(" ", 100));
    }

    @Test
    void parsesRangeForms() {
        assertArrayEquals(new long[]{0, 9}, AudioService.parseRange("bytes=0-9", 100));
        assertArrayEquals(new long[]{50, 99}, AudioService.parseRange("bytes=50-", 100));
        assertArrayEquals(new long[]{90, 99}, AudioService.parseRange("bytes=-10", 100));
        assertArrayEquals(new long[]{0, 99}, AudioService.parseRange("bytes=-500", 100));
        assertArrayEquals(new long[]{10, 99}, AudioService.parseRange("bytes=10-1000", 100));
    }

    @Test
    void rejectsInvalidRanges() {
        assertThrows(AudioService.RangeNotSatisfiable.class, () -> AudioService.parseRange("bytes=100-", 100));
        assertThrows(AudioService.RangeNotSatisfiable.class, () -> AudioService.parseRange("bytes=20-10", 100));
        assertThrows(AudioService.RangeNotSatisfiable.class, () -> AudioService.parseRange("bytes=-", 100));
        assertThrows(AudioService.RangeNotSatisfiable.class, () -> AudioService.parseRange("bytes=0-1,5-9", 100));
        assertThrows(AudioService.RangeNotSatisfiable.class, () -> AudioService.parseRange("items=0-1", 100));
    }

    @Test
    void mergesOverlappingMuteSpans() {
        List<Flag> flags = List.of(
                flag(1.0, 2.0, FlagAction.MUTE),
                flag(1.5, 2.5, FlagAction.MUTE),      // nakłada się na poprzednie -> [1.0, 2.5]
                flag(5.0, 6.0, FlagAction.MUTE),
                flag(0.0, 10.0, FlagAction.FLAG_ONLY) // nie wycisza, pomijane
        );
        assertEquals(2.5, StatsService.mutedSeconds(flags), 1e-9);
        assertEquals(0.0, StatsService.mutedSeconds(List.of()), 1e-9);
    }

    private static Flag flag(double start, double end, FlagAction action) {
        Flag f = new Flag();
        f.setStartS(start);
        f.setEndS(end);
        f.setAction(action);
        return f;
    }
}
