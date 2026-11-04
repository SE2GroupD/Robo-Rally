package com.groupd.roborally.maps.repository;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.net.URL;
import java.net.URLClassLoader;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClasspathMapCatalogRepositoryEdgeCaseTests {

    private static final String BOARD = """
            {"id":"board","name":"Board","kind":"game","width":10,"height":10,"tiles":[]}
            """;

    @TempDir
    Path directory;

    private String loadError(String catalog) throws Exception {
        Files.writeString(directory.resolve("catalog.json"), catalog);
        try (var isolated = new URLClassLoader(new URL[] {directory.toUri().toURL()}, null)) {
            return assertThrows(IllegalArgumentException.class,
                    () -> new ClasspathMapCatalogRepository(isolated).load("catalog.json")).getMessage();
        }
    }

    private static void assertContains(String expected, String message) {
        assertTrue(message.contains(expected), message);
    }

    @Test
    void verifySameTemplateCannotBeBothAStartAndAGameBoard() throws Exception {
        Files.writeString(directory.resolve("board.json"), BOARD);

        assertContains("duplicate template resource board.json", loadError("""
                {"defaultMapId":"x","startTemplates":["board.json"],"boardTemplates":["board.json"],"courses":[]}
                """));
    }

    @Test
    void verifyAResourceCannotBeListedTwice() throws Exception {
        Files.writeString(directory.resolve("board.json"), BOARD);

        assertContains("Duplicate resource: board.json", loadError("""
                {"defaultMapId":"x","startTemplates":[],"boardTemplates":["board.json","board.json"],"courses":[]}
                """));
    }

    @Test
    void verifyResourcePathsMustBeNonempty() throws Exception {
        assertContains("Resource path must be nonempty.", loadError("""
                {"defaultMapId":"x","startTemplates":[" "],"boardTemplates":[],"courses":[]}
                """));
    }

    @Test
    void verifyCatalogPathIsRequired() {
        var error = assertThrows(IllegalArgumentException.class, () -> new ClasspathMapCatalogRepository().load(null));

        assertContains("Resource path must be nonempty.", error.getMessage());
    }

    @Test
    void verifyEmptyFilesAreRejected() throws Exception {
        assertContains("catalog.json: Definition must not be null.", loadError(""));
    }

    @Test
    void verifyDefinitionsCannotBeNull() throws Exception {
        assertContains("catalog.json: Definition must not be null.", loadError("null"));
    }

    @Test
    void verifyDimensionsMustBeIntegers() throws Exception {
        Files.writeString(directory.resolve("board.json"), """
                {"id":"board","name":"Board","kind":"game","width":10.5,"height":10,"tiles":[]}
                """);

        assertContains("width must be a 32-bit integer.", loadError("""
                {"defaultMapId":"x","startTemplates":[],"boardTemplates":["board.json"],"courses":[]}
                """));
    }

    @Test
    void verifyDimensionsMustFitInAnInt() throws Exception {
        Files.writeString(directory.resolve("board.json"), """
                {"id":"board","name":"Board","kind":"game","width":2147483648,"height":10,"tiles":[]}
                """);

        assertContains("width must be a 32-bit integer.", loadError("""
                {"defaultMapId":"x","startTemplates":[],"boardTemplates":["board.json"],"courses":[]}
                """));
    }

    @Test
    void verifyNestedArraysAreCheckedToo() throws Exception {
        Files.writeString(directory.resolve("course.json"), """
                {"id":"c","name":"C","boards":[{"id":"g","templateId":"board","x":"3","y":0,"rotation":0}],"checkpoints":[]}
                """);

        assertContains("x must be a 32-bit integer.", loadError("""
                {"defaultMapId":"c","startTemplates":[],"boardTemplates":[],"courses":["course.json"]}
                """));
    }
}
