package com.groupd.roborally.room.dto.requests;

import com.groupd.roborally.game.model.Position;
import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;
import tools.jackson.databind.exc.MismatchedInputException;
import tools.jackson.databind.annotation.JsonDeserialize;

/** A start selection always names the map the player was looking at. */
@JsonDeserialize(using = SelectStartRequest.Deserializer.class)
public record SelectStartRequest(Position position, String mapId) {

    public static final class Deserializer extends ValueDeserializer<SelectStartRequest> {

        @Override
        public SelectStartRequest deserialize(JsonParser parser, DeserializationContext context) {
            JsonNode node = context.readTree(parser);
            if (!node.isObject()) {
                throw MismatchedInputException.from(parser, SelectStartRequest.class, "Start selection must be an object.");
            }

            var mapId = node.get("mapId");
            if (mapId != null && !mapId.isNull() && !mapId.isString()) {
                throw MismatchedInputException.from(parser, SelectStartRequest.class, "Map ID must be a string.");
            }

            var coordinates = node.get("position");
            Position position = null;
            if (coordinates != null && !coordinates.isNull()) {
                var x = coordinates.get("x");
                var y = coordinates.get("y");
                if (!isCoordinate(x) || !isCoordinate(y)) {
                    throw MismatchedInputException.from(parser, SelectStartRequest.class, "Start coordinates must be integer x and y values.");
                }
                position = new Position(x.intValue(), y.intValue());
            }

            return new SelectStartRequest(position, mapId == null || mapId.isNull() ? null : mapId.asString());
        }

        private static boolean isCoordinate(JsonNode value) {
            return value != null && value.isIntegralNumber() && value.canConvertToInt();
        }
    }
}
