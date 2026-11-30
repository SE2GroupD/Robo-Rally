package com.groupd.roborally.maps.service;

import com.groupd.roborally.maps.model.MapLayout;

import java.util.List;

/** Access to the validated map layout catalog. */
public interface MapLayoutService {
    List<MapLayout> getLayouts();

    MapLayout getDefaultLayout();

    MapLayout getLayout(String mapId);

    List<MapLayout> getLayoutsForOwner(String ownerId);

    boolean canSelect(String mapId, String playerId);
}
