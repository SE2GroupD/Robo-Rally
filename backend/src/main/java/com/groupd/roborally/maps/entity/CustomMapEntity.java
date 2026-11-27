package com.groupd.roborally.maps.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "custom_maps")
public class CustomMapEntity {
    @Id
    @Column(name = "map_id", nullable = false, updatable = false, length = 64)
    private String mapId;

    @Column(name = "owner_id", nullable = false, updatable = false, length = 128)
    private String ownerId;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(name = "layout_json", nullable = false, columnDefinition = "TEXT")
    private String layoutJson;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public CustomMapEntity() {}

    public CustomMapEntity(String mapId, String ownerId, String name, String layoutJson, Instant createdAt) {
        this.mapId = mapId;
        this.ownerId = ownerId;
        this.name = name;
        this.layoutJson = layoutJson;
        this.createdAt = createdAt;
    }

    public String getMapId() { return mapId; }
    public String getOwnerId() { return ownerId; }
    public String getName() { return name; }
    public String getLayoutJson() { return layoutJson; }
    public Instant getCreatedAt() { return createdAt; }
}
