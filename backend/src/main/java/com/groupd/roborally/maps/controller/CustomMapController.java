package com.groupd.roborally.maps.controller;

import com.groupd.roborally.config.BoardJsonMapperConfigurer;
import com.groupd.roborally.maps.model.MapLayout;
import com.groupd.roborally.maps.service.CustomMapService;
import com.groupd.roborally.room.repository.RoomRepository;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/custom-maps")
public class CustomMapController {
    private static final int MAX_UPLOAD_BYTES = 1_000_000;

    private final CustomMapService customMaps;
    private final RoomRepository rooms;
    private final ObjectMapper mapper;
    private final ObjectMapper uploadMapper = BoardJsonMapperConfigurer.configure(JsonMapper.builder(), true)
            .disable(DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .build();

    public CustomMapController(CustomMapService customMaps, RoomRepository rooms, ObjectMapper mapper) {
        this.customMaps = customMaps;
        this.rooms = rooms;
        this.mapper = mapper;
    }

    @GetMapping
    public List<MapLayout> list(@AuthenticationPrincipal Jwt jwt) {
        return customMaps.getOwnedLayouts(jwt.getSubject());
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public MapLayout upload(@RequestBody byte[] body, @AuthenticationPrincipal Jwt jwt) {
        if (body.length > MAX_UPLOAD_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Map files must be no larger than 1 MB.");
        }
        try {
            var tree = mapper.readTree(body);
            if (containsForbiddenRuntimeField(tree)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Map files cannot contain robots or occupying players.");
            }
            return customMaps.create(jwt.getSubject(), uploadMapper.treeToValue(tree, MapLayout.class));
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The selected file is not a valid map JSON file.", exception);
        }
    }

    @GetMapping({"/template", "/guide"})
    public ResponseEntity<byte[]> template() throws IOException {
        byte[] json = new ClassPathResource("custom-map-template.json").getInputStream().readAllBytes();
        return download(json, "robo-rally-custom-map-template.json", MediaType.APPLICATION_JSON);
    }

    @GetMapping("/{mapId}/download")
    public ResponseEntity<byte[]> download(@PathVariable String mapId, @AuthenticationPrincipal Jwt jwt) {
        MapLayout layout = customMaps.getOwned(jwt.getSubject(), mapId);
        try {
            String filename = layout.name().toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
            return download(mapper.writerWithDefaultPrettyPrinter().writeValueAsBytes(layout),
                    (filename.isBlank() ? "custom-map" : filename) + ".json", MediaType.APPLICATION_JSON);
        } catch (RuntimeException exception) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "The map could not be downloaded.", exception);
        }
    }

    @DeleteMapping("/{mapId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable String mapId, @AuthenticationPrincipal Jwt jwt) {
        if (rooms.isMapInUse(mapId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This map is being used by an active room.");
        }
        customMaps.delete(jwt.getSubject(), mapId);
    }

    private ResponseEntity<byte[]> download(byte[] bytes, String filename, MediaType mediaType) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(mediaType);
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build());
        return new ResponseEntity<>(bytes, headers, HttpStatus.OK);
    }

    private boolean containsForbiddenRuntimeField(tools.jackson.databind.JsonNode node) {
        if (node == null) return false;
        if (node.isObject() && (node.has("occupyingPlayerId") || node.has("robot"))) return true;
        if (node.isObject() || node.isArray()) {
            for (var child : node) if (containsForbiddenRuntimeField(child)) return true;
        }
        return false;
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleMapError(ResponseStatusException exception) {
        String message = exception.getReason() == null ? "The custom map request failed." : exception.getReason();
        return ResponseEntity.status(exception.getStatusCode()).body(Map.of("message", message));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<Map<String, String>> handleStorageError(DataAccessException exception) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("message", "Custom map storage is unavailable. Check the game database schema."));
    }
}
